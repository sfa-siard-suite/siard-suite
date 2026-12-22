package ch.admin.bar.siard2.api.export;

import java.io.IOException;

/** A table export failed; nothing it wrote is left, unless the message says otherwise. */
public class ExportException extends IOException {

    private final String path;

    public ExportException(String path, String message) {
        super(message);
        this.path = path;
    }

    public ExportException(String path, String message, Throwable cause) {
        super(message, cause);
        this.path = path;
    }

    /** The path the failure is about (a file or folder of the export, a LOB's path in the archive), or null. */
    public String getPath() {
        return path;
    }
}
