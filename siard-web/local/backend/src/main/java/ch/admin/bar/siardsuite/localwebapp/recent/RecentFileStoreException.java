package ch.admin.bar.siardsuite.localwebapp.recent;

/** The recent-file store could not be opened or queried; surfaces as a problem-details 500. */
public class RecentFileStoreException extends RuntimeException {

    public RecentFileStoreException(String message, Throwable cause) {
        super(message, cause);
    }
}
