package ch.admin.bar.siard2.api.export;

/** A table export was cancelled through its {@link ExportListener}; what it wrote is deleted. */
public class ExportCancelledException extends ExportException {

    public ExportCancelledException() {
        super(null, "The export was cancelled");
    }
}
