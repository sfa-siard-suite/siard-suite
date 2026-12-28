package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaTable;
import ch.admin.bar.siard2.api.Schema;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siard2.cmd.MetaDataFromDb;
import ch.admin.bar.siard2.cmd.PrimaryDataFromDb;
import ch.admin.bar.siardsuite.localwebapp.archiving.ArchiveRunDto.TableRecords;
import jakarta.enterprise.context.ApplicationScoped;

import java.io.IOException;
import java.io.PrintWriter;
import java.io.Writer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

/** Writes the archive file of a run. A bean of its own, so that tests can hold a run or make it fail. */
@ApplicationScoped
public class ArchiveRunWriter {

    // siard-cmd stops a query after 30 seconds by default; 0 is no limit, as in the desktop (design D6)
    private static final int NO_QUERY_TIMEOUT = 0;

    /**
     * Writes the database to the new file {@code file}: reads the structure again, because the views option changes
     * it, then the records.
     *
     * @return the number of records written per table
     */
    public List<TableRecords> writeFull(ArchiveRun run, Connection connection, Path file)
            throws IOException, SQLException {
        Archive archive = ArchiveImpl.newInstance();
        archive.create(file.toFile());
        return closing(archive, () -> {
            MetaDataFromDb structure = MetaDataFromDb.newInstance(connection.getMetaData(), archive.getMetaData());
            structure.setQueryTimeout(NO_QUERY_TIMEOUT);
            structure.download(run.request().viewsAsTables(), false, run);
            archive.getMetaData().setDbName(run.dbName());
            run.request().metadata().applyTo(archive.getMetaData());

            run.readingRecords();
            PrimaryDataFromDb records = PrimaryDataFromDb.newInstance(connection, archive);
            records.setQueryTimeout(NO_QUERY_TIMEOUT);
            // its texts are for the command line
            records.setOut(new PrintWriter(Writer.nullWriter()));
            records.setTableListener(run);
            records.download(run);
            return recordsPerTable(archive);
        });
    }

    /** Copies the preview's archive to {@code file} and sets the entered metadata in the copy. */
    public void writeMetadata(ArchiveRun run, Path previewFile, Path file) throws IOException, SQLException {
        Files.copy(previewFile, file, StandardCopyOption.REPLACE_EXISTING);
        Archive archive = ArchiveImpl.newInstance();
        archive.open(file.toFile());
        closing(archive, () -> {
            run.request().metadata().applyTo(archive.getMetaData());
            return null;
        });
    }

    private interface Writing<T> {
        T write() throws IOException, SQLException;
    }

    /** Closes the archive also when writing fails; the failure of the writing is the one that is thrown. */
    private static <T> T closing(Archive archive, Writing<T> writing) throws IOException, SQLException {
        T result;
        try {
            result = writing.write();
        } catch (IOException | SQLException | RuntimeException | Error e) {
            try {
                archive.close();
            } catch (IOException | RuntimeException closeFailure) {
                e.addSuppressed(closeFailure);
            }
            throw e;
        }
        archive.close();
        return result;
    }

    // siard-api sets a table's number of rows to the number of records it has written
    private static List<TableRecords> recordsPerTable(Archive archive) {
        List<TableRecords> tables = new ArrayList<>();
        for (Schema schema : archive.getSchemas()) {
            for (Table table : schema.getTables()) {
                MetaTable metaTable = table.getMetaTable();
                tables.add(new TableRecords(schema.getMetaSchema().getName(), metaTable.getName(),
                        metaTable.getRows()));
            }
        }
        return tables;
    }
}
