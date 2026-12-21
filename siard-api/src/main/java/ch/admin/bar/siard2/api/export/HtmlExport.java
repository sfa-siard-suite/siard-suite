package ch.admin.bar.siard2.api.export;

import ch.admin.bar.siard2.api.Cell;
import ch.admin.bar.siard2.api.MetaColumn;
import ch.admin.bar.siard2.api.MetaTable;
import ch.admin.bar.siard2.api.facade.TableRecordFacade;
import ch.admin.bar.siard2.api.primary.TableRecordDispenserImpl;

import java.io.BufferedWriter;
import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.UncheckedIOException;
import java.io.Writer;

/**
 * Writes a table as an HTML page, row by row as the records are read, so memory use does not grow with the table.
 */
public class HtmlExport {

    private final MetaTable metaTable;

    private final HtmlExportConfig config;

    private final ValueRendererRegistry rendererRegistry;

    public HtmlExport(MetaTable metaTable) throws IOException {
        this(metaTable, HtmlExportConfig.defaultConfig());
    }

    public HtmlExport(MetaTable metaTable, HtmlExportConfig config) throws IOException {
        this(metaTable, config, ValueRendererRegistry.createDefault());
    }

    public HtmlExport(MetaTable metaTable, HtmlExportConfig config, ValueRendererRegistry rendererRegistry) throws IOException {
        this.metaTable = metaTable;
        this.config = config;
        this.rendererRegistry = rendererRegistry;
    }

    public void write(OutputStream outputStream, File folderLobs) {
        try (Writer writer = new BufferedWriter(new OutputStreamWriter(outputStream, config.charset()))) {
            write(writer, new LobFileHandler(folderLobs), rows -> {
            });
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    /** Called after each written row with the number of rows written; may throw to stop the export. */
    interface RowListener {
        void rowDone(long rows) throws IOException;
    }

    void write(Writer writer, LobFileHandler lobFileHandler, RowListener rowListener) throws IOException {
        try (TableRecordDispenserImpl dispenser = new TableRecordDispenserImpl(metaTable.getTable())) {
            ValueRenderingContext context = new ValueRenderingContext(lobFileHandler, config, rendererRegistry);
            writer.write(HtmlTemplate.documentStart(metaTable.getName(), metaTable.getName(), metaTable.getDescription()));
            writer.write(HtmlTemplate.rowStart());
            for (MetaColumn column : metaTable.getMetaColumns()) {
                writer.write(HtmlTemplate.tableHeader(column.getName()));
            }
            writer.write(HtmlTemplate.rowEnd());
            for (long row = 0; row < metaTable.getRows(); row++) {
                writer.write(HtmlTemplate.rowStart());
                for (Cell cell : new TableRecordFacade(dispenser.get()).getCells()) {
                    writer.write(HtmlTemplate.tableCell(rendererRegistry.render(cell, context)));
                }
                writer.write(HtmlTemplate.rowEnd());
                rowListener.rowDone(row + 1);
            }
            writer.write(HtmlTemplate.documentEnd());
        }
    }
}
