package ch.admin.bar.siardsuite.localwebapp.preview;

import ch.admin.bar.siardsuite.localwebapp.database.DbmsConnectionData;
import ch.enterag.utils.background.Progress;

import java.nio.file.Path;
import java.sql.Connection;
import java.util.function.Consumer;

/** Connects to a database and writes its structure, without table data, to a new archive file. */
public interface PreviewLoader {

    /**
     * @param connected called with the open connection before the structure is loaded, so a cancel
     *                  can close it while a query runs
     * @return the closed archive file and the still open connection; on failure both are released
     */
    Loaded load(DbmsConnectionData database, Progress progress, Consumer<Connection> connected) throws Exception;

    record Loaded(Path file, Connection connection) {
    }
}
