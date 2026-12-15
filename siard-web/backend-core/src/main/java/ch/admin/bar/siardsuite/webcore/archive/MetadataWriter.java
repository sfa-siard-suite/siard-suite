package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ChangeDto;
import jakarta.enterprise.context.ApplicationScoped;

import java.io.IOException;
import java.nio.file.Path;
import java.util.List;

/**
 * Writes metadata changes into an archive file (design D5, step 3): opens it writable, applies the changes
 * and closes it, which saves the metadata. A bean of its own, so that tests can make a write fail.
 */
@ApplicationScoped
public class MetadataWriter {

    /** {@code changes} have been validated, so applying them does not fail on their content. */
    public void write(Path file, List<ChangeDto> changes) throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        archive.open(file.toFile());
        try {
            MetadataEdits.apply(archive, changes);
        } finally {
            archive.close();
        }
    }
}
