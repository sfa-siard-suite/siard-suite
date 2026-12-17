package ch.admin.bar.siardsuite.localwebapp.log;

import io.quarkus.runtime.StartupEvent;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.enterprise.event.Observes;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * Deletes the log files of all but the newest runs at startup (add-local-web-log-file design D3).
 * A run is named by its start time and process id, so sorting the names newest first sorts the
 * runs; this run is the newest. Other files in the folder are never touched.
 */
@ApplicationScoped
public class LogFiles {

    private static final Logger LOG = LoggerFactory.getLogger(LogFiles.class);

    static final int KEPT_RUNS = 20;
    static final Pattern LOG_FILE = Pattern.compile(
            Pattern.quote(LogFileConfigSource.PREFIX) + "(\\d{4}-\\d{2}-\\d{2}T\\d{2}-\\d{2}-\\d{2}-\\d+)\\.log(\\.1)?");

    /** Deletes one file; replaceable in tests. */
    interface Deleter {
        void delete(Path file) throws IOException;
    }

    @ConfigProperty(name = "quarkus.log.file.path")
    String currentFile;

    void removeOldRuns(@Observes StartupEvent event) {
        Path folder = Path.of(currentFile).toAbsolutePath().getParent();
        if (folder != null) {
            removeOldRuns(folder, Files::delete);
        }
    }

    static void removeOldRuns(Path folder, Deleter deleter) {
        Map<String, List<Path>> runs = new TreeMap<>(Comparator.reverseOrder());
        try (Stream<Path> entries = Files.list(folder)) {
            entries.filter(Files::isRegularFile).forEach(file -> {
                Matcher name = LOG_FILE.matcher(file.getFileName().toString());
                if (name.matches()) {
                    runs.computeIfAbsent(name.group(1), run -> new ArrayList<>()).add(file);
                }
            });
        } catch (IOException | RuntimeException e) {
            LOG.warn("Could not list the log folder {}", folder, e);
            return;
        }
        runs.values().stream().skip(KEPT_RUNS).flatMap(List::stream).forEach(file -> {
            try {
                deleter.delete(file);
            } catch (IOException | RuntimeException e) {
                // a cleanup failure must never stop the start
                LOG.warn("Could not delete the old log file {}", file, e);
            }
        });
    }
}
