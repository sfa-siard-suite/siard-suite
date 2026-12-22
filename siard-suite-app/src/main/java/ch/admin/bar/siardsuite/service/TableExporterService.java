package ch.admin.bar.siardsuite.service;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.export.ExportException;
import ch.admin.bar.siard2.api.export.ExportListener;
import ch.admin.bar.siard2.api.export.TableExport;
import lombok.Builder;
import lombok.NonNull;
import lombok.RequiredArgsConstructor;

import java.io.File;
import java.util.List;

/**
 * Exports the selected tables of an archive as HTML to {@code exportDir}: {@code <schema>/<table>.html} and the
 * table's LOBs below {@code <schema>/<table>/} (spec archive-html-export).
 */
@RequiredArgsConstructor
@Builder
public class TableExporterService {

    @NonNull
    private final Archive archive;

    @NonNull
    private final List<TableExport.TableName> tables;

    @NonNull
    private final File exportDir;

    /**
     * @throws ExportException if a table's page or LOB folder exists already or the export fails; nothing written is
     *                         left then
     */
    public void export() throws ExportException {
        new TableExport(archive, tables, exportDir.toPath(), ExportListener.NONE).run();
    }
}
