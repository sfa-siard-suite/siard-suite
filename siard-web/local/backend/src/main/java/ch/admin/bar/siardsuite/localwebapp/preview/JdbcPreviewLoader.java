package ch.admin.bar.siardsuite.localwebapp.preview;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siard2.cmd.MetaDataFromDb;
import ch.admin.bar.siardsuite.localwebapp.database.DbmsConnectionData;
import ch.enterag.utils.background.Progress;
import jakarta.enterprise.context.ApplicationScoped;

import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.util.function.Consumer;

/** Loads the structure as the desktop's preview does: metadata only, views not as tables. */
@ApplicationScoped
public class JdbcPreviewLoader implements PreviewLoader {

    @Override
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
            Archive archive = ArchiveImpl.newInstance();
            archive.create(file.toFile());
            try {
                MetaDataFromDb.newInstance(connection.getMetaData(), archive.getMetaData())
                        .download(false, false, progress);
                archive.getMetaData().setDbName(database.dbName());
            } finally {
                archive.close();
            }
            return new Loaded(file, connection);
        } catch (Exception | Error e) {
            Releases.close(connection);
            Releases.delete(file);
            throw e;
        }
    }
}
