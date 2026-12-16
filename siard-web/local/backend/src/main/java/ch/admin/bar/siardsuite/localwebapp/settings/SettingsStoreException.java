package ch.admin.bar.siardsuite.localwebapp.settings;

/** The settings store could not be opened or queried; surfaces as a problem-details 500. */
public class SettingsStoreException extends RuntimeException {

    public SettingsStoreException(String message, Throwable cause) {
        super(message, cause);
    }
}
