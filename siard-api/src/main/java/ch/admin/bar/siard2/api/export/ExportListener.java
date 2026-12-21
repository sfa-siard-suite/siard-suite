package ch.admin.bar.siard2.api.export;

/** Follows a {@link TableExport} and can cancel it. Called on the exporting thread. */
public interface ExportListener {

    ExportListener NONE = new ExportListener() {
    };

    /** After each row of {@code table}, with the rows of that table done so far. */
    default void rowsDone(TableExport.TableName table, long rows) {
    }

    /** After the page and LOBs of {@code table} are written. */
    default void tableDone(TableExport.TableName table) {
    }

    /** Asked after each row; true stops the export, which then deletes what it wrote. */
    default boolean cancelRequested() {
        return false;
    }
}
