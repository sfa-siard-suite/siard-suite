package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siard2.api.Cell;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.facade.TableRecordFacade;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchDto;

import java.io.IOException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * One bounded search request (design D5): scans from a row on the archive's search cursor and
 * compares the displayed text of each cell, at most {@code maxRows} rows or {@code maxTime}, and
 * at most up to an end row (improve-table-search D2).
 */
final class SearchScan {

    private SearchScan() {
    }

    /**
     * Scans rows {@code start} to {@code until} (exclusive, cut to the table's rows) and answers the
     * first row with a match, with every matching column of that row (improve-table-search D1).
     */
    static SearchDto run(RowCursors cursors, Table table, long start, long until, String query, boolean matchCase,
                         long maxRows, Duration maxTime) throws IOException {
        long end = Math.min(until, table.getMetaTable().getRows());
        if (start >= end) {
            return SearchDto.noMatch();
        }
        String needle = matchCase ? query : query.toLowerCase(Locale.ROOT);
        long deadline = System.nanoTime() + maxTime.toNanos();
        cursors.startSearch(table, start);
        for (long scanned = 0; cursors.searchPosition() < end; scanned++) {
            if (scanned >= maxRows || System.nanoTime() > deadline) {
                return new SearchDto(false, null, List.of(), false, cursors.searchPosition());
            }
            long row = cursors.searchPosition();
            List<Cell> cells = new TableRecordFacade(cursors.nextSearchRecord()).getCells();
            List<Integer> columns = new ArrayList<>();
            for (int c = 0; c < cells.size(); c++) {
                if (matches(cells.get(c), needle, matchCase)) {
                    columns.add(c);
                }
            }
            if (!columns.isEmpty()) {
                return new SearchDto(true, row, columns, false, null);
            }
        }
        return SearchDto.noMatch();
    }

    /** Whether the cell's displayed text (its first 4096 characters; binary cells have none) contains the needle. */
    private static boolean matches(Cell cell, String needle, boolean matchCase) throws IOException {
        if (cell.isNull() || CellRenderer.isBinary(cell)) {
            return false;
        }
        String text = CellRenderer.text(cell, CellRenderer.MAX_TEXT);
        return (matchCase ? text : text.toLowerCase(Locale.ROOT)).contains(needle);
    }
}
