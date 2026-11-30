package ch.admin.bar.siardsuite.localwebapp.recent;

import java.nio.file.Path;
import java.util.List;

/** The persisted list of recently opened archives. Failures throw {@link RecentFileStoreException}. */
public interface RecentFileStore {

    /** Records an open of the absolute, normalised {@code file}; a known file only gets a new time. */
    void record(Path file);

    /** All recorded files, most recently opened first. Does not check whether they still exist. */
    List<RecentFile> list();

    /** Removes the entry, never the file; false if the id is unknown. */
    boolean delete(long id);
}
