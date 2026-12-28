package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siardsuite.webcore.archive.PartFile;
import jakarta.enterprise.context.ApplicationScoped;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/**
 * The renames at the end of a run. A bean of its own, so that tests can refuse one on every system, as Windows does
 * for a file or folder in use.
 */
@ApplicationScoped
public class FileMoves {

    /** Renames a file or folder; fails if the new name exists. */
    public void rename(Path from, Path to) throws IOException {
        Files.move(from, to);
    }

    /** Renames the part file to the target, replacing a file there. */
    public void replace(Path part, Path target) throws IOException {
        PartFile.rename(part, target);
    }
}
