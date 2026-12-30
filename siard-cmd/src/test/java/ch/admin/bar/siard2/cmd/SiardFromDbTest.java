package ch.admin.bar.siard2.cmd;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.mockito.MockedStatic;

import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.SQLException;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.CALLS_REAL_METHODS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.mockStatic;
import static org.mockito.Mockito.when;

class SiardFromDbTest {

    private static final String URL = "jdbc:postgresql://localhost/test";

    @TempDir
    private Path folder;
    private final StringWriter err = new StringWriter();

    @Test
    void failureDeletesTheIncompleteArchive() throws Exception {
        Path file = folder.resolve("test.siard");
        AtomicBoolean existedAtFailure = new AtomicBoolean();
        DatabaseMetaData metaData = mock(DatabaseMetaData.class);
        when(metaData.getURL()).thenReturn(URL);
        Connection connection = mock(Connection.class);
        when(connection.getMetaData()).thenReturn(metaData).thenAnswer(call -> {
            existedAtFailure.set(Files.exists(file));
            throw new SQLException("lost");
        });
        SiardConnection siardConnection = mock(SiardConnection.class);
        when(siardConnection.createValidConnection(any(), any(), any())).thenReturn(connection);

        int exitCode;
        try (MockedStatic<SiardConnection> connections = mockStatic(SiardConnection.class, CALLS_REAL_METHODS)) {
            connections.when(SiardConnection::getSiardConnection).thenReturn(siardConnection);
            exitCode = archive(file);
        }

        assertThat(exitCode).isEqualTo(1);
        assertThat(err.toString()).contains("lost");
        assertThat(existedAtFailure).isTrue();
        assertThat(file).doesNotExist();
    }

    @Test
    void existingFileIsRefusedAndKept() throws Exception {
        Path file = Files.writeString(folder.resolve("test.siard"), "older archive");

        int exitCode = archive(file);

        assertThat(exitCode).isEqualTo(1);
        assertThat(file).hasContent("older archive");
    }

    private int archive(Path file) {
        ArchiveConfig config = new ArchiveConfig(URL, "user", "password", file, null, false, false, 1, 1,
                                                 null, null, null, null);
        return new SiardFromDb(config).run(new PrintWriter(new StringWriter()), new PrintWriter(err, true));
    }
}
