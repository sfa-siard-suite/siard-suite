package ch.admin.bar.siard2.cmd;

import ch.admin.bar.siard2.api.Table;

/** Is told which table {@link MetaDataFromDb} or {@link PrimaryDataFromDb} reads. */
@FunctionalInterface
public interface TableListener {

    /**
     * Called before a table is read.
     *
     * @param table    the table
     * @param position its position among all tables of the archive, starting at 1
     * @param tables   the number of tables in the archive
     */
    void tableStarted(Table table, int position, int tables);

    /** Called when all tables are read. */
    default void tablesFinished() {
    }
}
