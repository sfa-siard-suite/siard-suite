package ch.admin.bar.siard2.cmd;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaColumn;
import ch.admin.bar.siard2.api.MetaData;
import ch.admin.bar.siard2.api.Schema;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.enterag.utils.background.Progress;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.io.PrintWriter;
import java.io.SequenceInputStream;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Blob;
import java.sql.Clob;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import java.util.zip.ZipFile;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/** The database is mocked; the archive is written for real. CI also runs this class on Windows. */
class PrimaryDataFromDbTest {

    /** More than the MIME type detection reads ahead, so the object's file is open when reading fails. */
    private static final int LARGE = 1_000_000;

    @TempDir
    private Path folder;
    private Path file;
    private Archive archive;
    private Set<Path> temporaryBefore;

    private final Connection connection = mock(Connection.class);
    private final Statement statement = mock(Statement.class);
    private final ResultSet resultSet = mock(ResultSet.class);

    @BeforeEach
    void createArchive() throws Exception {
        temporaryBefore = temporaryFolders();
        file = folder.resolve("test.siard");
        archive = ArchiveImpl.newInstance();
        archive.create(file.toFile());
        MetaData metaData = archive.getMetaData();
        metaData.setDbName("test");
        metaData.setDataOwner("test");
        metaData.setDataOriginTimespan("2026");

        ResultSetMetaData resultSetMetaData = mock(ResultSetMetaData.class);
        when(resultSetMetaData.getColumnCount()).thenReturn(1);
        when(connection.createStatement(anyInt(), anyInt(), anyInt())).thenReturn(statement);
        when(statement.executeQuery(anyString())).thenReturn(resultSet);
        when(resultSet.getStatement()).thenReturn(statement);
        when(resultSet.getMetaData()).thenReturn(resultSetMetaData);
    }

    @Test
    void listenerReceivesEachTableOnceInOrder() throws Exception {
        createTable("a", "first");
        createTable("a", "second");
        createTable("b", "third");
        List<String> started = new ArrayList<>();
        PrimaryDataFromDb download = download();
        download.setTableListener(new TableListener() {
            @Override
            public void tableStarted(Table table, int position, int tables) {
                started.add(position + "/" + tables + " " + table.getMetaTable().getName());
            }

            @Override
            public void tablesFinished() {
                started.add("finished");
            }

            @Override
            public void readingEnded() {
                started.add("reading ended");
            }
        });

        download.download(null);

        archive.close();
        assertThat(started).containsExactly("1/3 first", "2/3 second", "3/3 third", "finished", "reading ended");
    }

    @Test
    void failureWithinALargeObjectLeavesNothingOpen() throws Exception {
        createTable("a", "photos");
        InputStream breaking = new SequenceInputStream(new ByteArrayInputStream(new byte[LARGE]), new BrokenStream());
        Blob complete = blob(new ByteArrayInputStream(new byte[LARGE]));
        Blob broken = blob(breaking);
        when(resultSet.next()).thenReturn(true);
        when(resultSet.getBlob(1)).thenReturn(complete, broken);

        assertThatThrownBy(() -> download().download(null)).isInstanceOf(IOException.class).hasMessage("broken");

        verify(resultSet).close();
        verify(statement).close();
        assertNothingLeft();
    }

    @Test
    void failureWithinALargeTextLeavesNothingOpen() throws Exception {
        createTable("a", "letters", "CLOB");
        InputStream breaking = new SequenceInputStream(new ByteArrayInputStream(new byte[LARGE]), new BrokenStream());
        Clob broken = mock(Clob.class);
        when(broken.getCharacterStream()).thenReturn(new InputStreamReader(breaking, StandardCharsets.UTF_8));
        when(resultSet.next()).thenReturn(true);
        when(resultSet.getClob(1)).thenReturn(broken);

        assertThatThrownBy(() -> download().download(null)).isInstanceOf(IOException.class).hasMessage("broken");

        verify(resultSet).close();
        verify(statement).close();
        assertNothingLeft();
    }

    @Test
    void failureOfTheNextRecordLeavesNothingOpen() throws Exception {
        createTable("a", "photos");
        Blob complete = blob(new ByteArrayInputStream(new byte[LARGE]));
        when(resultSet.next()).thenReturn(true).thenThrow(new SQLException("lost"));
        when(resultSet.getBlob(1)).thenReturn(complete);

        assertThatThrownBy(() -> download().download(null)).isInstanceOf(SQLException.class).hasMessage("lost");

        verify(resultSet).close();
        verify(statement).close();
        assertNothingLeft();
    }

    @Test
    void refusedQueryLeavesNothingOpen() throws Exception {
        createTable("a", "photos");
        when(statement.executeQuery(anyString())).thenThrow(new SQLException("denied"));

        assertThatThrownBy(() -> download().download(null)).isInstanceOf(SQLException.class).hasMessage("denied");

        verify(statement).close();
        assertNothingLeft();
    }

    @Test
    void cancelDropsTheLargeObjectsOfTheTable() throws Exception {
        Table table = createTable("a", "photos");
        Blob complete = blob(new ByteArrayInputStream(new byte[LARGE]));
        when(resultSet.getBlob(1)).thenReturn(complete);
        AtomicBoolean cancelled = new AtomicBoolean();
        Progress progress = mock(Progress.class);
        when(progress.cancelRequested()).thenAnswer(call -> cancelled.get());
        // the second record is read after the cancel and not stored any more
        when(resultSet.next()).thenReturn(true).thenAnswer(call -> {
            cancelled.set(true);
            return true;
        });
        AtomicInteger foldersAtTheEndOfReading = new AtomicInteger();
        PrimaryDataFromDb download = download();
        download.setTableListener(new TableListener() {
            @Override
            public void tableStarted(Table started, int position, int tables) {
            }

            @Override
            public void readingEnded() {
                try {
                    // the query is closed, the large object is not yet deleted
                    verify(resultSet).close();
                    verify(statement).close();
                    foldersAtTheEndOfReading.set(temporaryFolders().size() - temporaryBefore.size());
                } catch (IOException | SQLException e) {
                    throw new IllegalStateException(e);
                }
            }
        });

        assertThatThrownBy(() -> download.download(progress)).isInstanceOf(IOException.class)
                .hasMessageContaining("cancelled");

        assertThat(foldersAtTheEndOfReading).hasValue(1);
        String lob = "content/" + table.getParentSchema().getMetaSchema().getFolder() + "/"
                + table.getMetaTable().getFolder() + "/lob0/record0.bin";
        archive.close();
        try (ZipFile written = new ZipFile(file.toFile())) {
            assertThat(written.getEntry(lob)).isNull();
        }
        Files.delete(file);
        assertThat(temporaryFolders()).isEqualTo(temporaryBefore);
    }

    @Test
    void cancelStopsCopyingTheLargeObjects() throws Exception {
        createTable("a", "photos");
        Blob complete = blob(new ByteArrayInputStream(new byte[LARGE]));
        when(resultSet.next()).thenReturn(true, false);
        when(resultSet.getBlob(1)).thenReturn(complete);
        AtomicBoolean cancelled = new AtomicBoolean();
        Progress progress = mock(Progress.class);
        when(progress.cancelRequested()).thenAnswer(call -> cancelled.get());
        // all records are read; only copying the large object into the archive is left
        doAnswer(call -> {
            cancelled.set(true);
            return null;
        }).when(resultSet).close();
        AtomicInteger foldersAtTheEndOfReading = new AtomicInteger();
        PrimaryDataFromDb download = download();
        download.setTableListener(new TableListener() {
            @Override
            public void tableStarted(Table started, int position, int tables) {
            }

            @Override
            public void readingEnded() {
                try {
                    foldersAtTheEndOfReading.set(temporaryFolders().size() - temporaryBefore.size());
                } catch (IOException e) {
                    throw new IllegalStateException(e);
                }
            }
        });

        assertThatThrownBy(() -> download.download(progress)).isInstanceOf(IOException.class)
                .hasMessageContaining("cancelled");

        assertThat(foldersAtTheEndOfReading).as("folders when the copying stopped").hasValue(1);
        assertNothingLeft();
    }

    @Test
    void failureWhileCopyingLargeObjectsLeavesNothingOpen() throws Exception {
        Table table = createTable("a", "photos");
        String lob = "content/" + table.getParentSchema().getMetaSchema().getFolder() + "/"
                + table.getMetaTable().getFolder() + "/lob0/record0.bin";
        // an entry of the same name makes copying the object into the archive fail
        try (OutputStream entry = ((ArchiveImpl) archive).createFileEntry(lob)) {
            entry.write(1);
        }
        Blob complete = blob(new ByteArrayInputStream(new byte[LARGE]));
        when(resultSet.next()).thenReturn(true, false);
        when(resultSet.getBlob(1)).thenReturn(complete);

        assertThatThrownBy(() -> download().download(null)).isInstanceOf(IOException.class);

        assertNothingLeft();
    }

    private PrimaryDataFromDb download() {
        PrimaryDataFromDb download = PrimaryDataFromDb.newInstance(connection, archive);
        download.setOut(new PrintWriter(new StringWriter()));
        return download;
    }

    private Table createTable(String schemaName, String name) throws IOException {
        return createTable(schemaName, name, "BLOB");
    }

    private Table createTable(String schemaName, String name, String type) throws IOException {
        Schema schema = archive.getSchema(schemaName);
        if (schema == null) {
            schema = archive.createSchema(schemaName);
        }
        Table table = schema.createTable(name);
        MetaColumn column = table.getMetaTable().createMetaColumn("content");
        column.setType(type);
        column.setTypeOriginal(type);
        return table;
    }

    private static Blob blob(InputStream content) throws SQLException {
        Blob blob = mock(Blob.class);
        when(blob.getBinaryStream()).thenReturn(content);
        return blob;
    }

    /** The archive can be closed and deleted (Windows refuses to delete an open file), and no folder is left. */
    private void assertNothingLeft() throws IOException {
        archive.close();
        Files.delete(file);
        assertThat(temporaryFolders()).isEqualTo(temporaryBefore);
    }

    /** siard-api's folders for large objects; other SIARD tests use names with a different start. */
    private static Set<Path> temporaryFolders() throws IOException {
        try (Stream<Path> paths = Files.list(Path.of(System.getProperty("java.io.tmpdir")))) {
            return paths.filter(path -> path.getFileName().toString().startsWith("siardcontent_")).collect(Collectors.toSet());
        }
    }

    private static final class BrokenStream extends InputStream {
        @Override
        public int read() throws IOException {
            throw new IOException("broken");
        }
    }
}
