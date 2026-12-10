package ch.admin.bar.siardsuite.localwebapp.preview;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siard2.cmd.MetaDataFromDb;
import ch.admin.bar.siardsuite.localwebapp.database.DbmsConnectionData;
import ch.enterag.utils.ProgramInfo;
import ch.enterag.utils.background.Progress;
import jakarta.enterprise.context.ApplicationScoped;
import org.eclipse.microprofile.config.ConfigProvider;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.util.function.Consumer;

/**
 * Connects to a database and writes its structure, without table data, to a new archive file, as
 * the desktop's preview does: metadata only, views not as tables.
 */
@ApplicationScoped
public class JdbcPreviewLoader {

    /** The closed archive file and the still open connection. */
    public record Loaded(Path file, Connection connection) {
    }

    /**
     * @param connected called with the open connection before the structure is loaded, so a cancel
     *                  can close it while a query runs
     * @return the closed archive file and the still open connection; on failure both are released
     */
    public Loaded load(DbmsConnectionData database, Progress progress, Consumer<Connection> connected)
            throws Exception {
        Class.forName(database.dbms().driverClassName());
        Connection connection = DriverManager.getConnection(
                database.jdbcConnectionString(), database.user(), database.password());
        Path file = null;
        try {
            connected.accept(connection);
            connection.setAutoCommit(false);
            file = Files.createTempFile("siard-preview-", ".siard");
            // ArchiveImpl.create refuses an existing file
            Files.delete(file);
            ensureProgramInfo();
            Archive archive = ArchiveImpl.newInstance();
            archive.create(file.toFile());
            try {
                MetaDataFromDb.newInstance(connection.getMetaData(), archive.getMetaData())
                        .download(false, false, progress);
                archive.getMetaData().setDbName(database.dbName());
            } catch (Exception | Error e) {
                // closing a half-filled archive fails validation; keep the download's exception
                try {
                    archive.close();
                } catch (Exception closeFailure) {
                    e.addSuppressed(closeFailure);
                }
                throw e;
            }
            archive.close();
            // ends the metadata transaction: its row counts lock every table until it ends
            connection.rollback();
            return new Loaded(file, connection);
        } catch (Exception | Error e) {
            Releases.close(connection);
            Releases.delete(file);
            throw e;
        }
    }

    /** MetaDataFromDb writes the producer from this singleton; the desktop sets it at startup. */
    private static synchronized void ensureProgramInfo() {
        try {
            ProgramInfo.getProgramInfo();
        } catch (RuntimeException notInitialized) {
            String version = ConfigProvider.getConfig().getValue("quarkus.application.version", String.class);
            ProgramInfo.getProgramInfo("SIARD Suite", version, "SIARD Suite", version,
                    "Local web app to archive databases in .siard files",
                    "Swiss Federal Archives, Berne, Switzerland, 2007-2026");
        }
    }
}
