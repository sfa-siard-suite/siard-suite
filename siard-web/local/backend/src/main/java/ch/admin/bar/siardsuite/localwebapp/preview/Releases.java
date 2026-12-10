package ch.admin.bar.siardsuite.localwebapp.preview;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.SQLException;

/** Frees what a preview holds; a failure is logged, never thrown, so the other resource is freed too. */
final class Releases {

    private static final Logger LOG = LoggerFactory.getLogger(Releases.class);

    private Releases() {
    }

    static void close(Connection connection) {
        if (connection == null) {
            return;
        }
        try {
            connection.close();
        } catch (SQLException | RuntimeException e) {
            // the class only: a driver message may echo connection properties
            LOG.warn("Could not close the preview's database connection ({})", e.getClass().getName());
        }
    }

    static void delete(Path file) {
        if (file == null) {
            return;
        }
        try {
            Files.deleteIfExists(file);
        } catch (IOException e) {
            LOG.warn("Could not delete the preview's temporary archive", e);
        }
    }
}
