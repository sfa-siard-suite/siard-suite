/*======================================================================
PrimaryDataFromDb transfers primary data from databases to SIARD files. 
Application : Siard2
Description : Transfers primary data from databases to SIARD files.
------------------------------------------------------------------------
Copyright  : Swiss Federal Archives, Berne, Switzerland, 2008
Created    : 01.09.2016, Hartwig Thomas, Enter AG, Rüti ZH
======================================================================*/
package ch.admin.bar.siard2.cmd;

import ch.admin.bar.siard2.api.*;
import ch.enterag.sqlparser.identifier.QualifiedId;
import ch.enterag.utils.StopWatch;
import ch.enterag.utils.background.Progress;
import lombok.extern.slf4j.Slf4j;
import org.apache.tika.Tika;

import javax.xml.datatype.Duration;
import java.io.BufferedInputStream;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.PrintWriter;
import java.math.BigDecimal;
import java.math.BigInteger;
import java.net.URL;
import java.sql.*;

/**
 * Transfers primary data from databases to SIARD files.
 *
 * @author Hartwig Thomas
 */
@Slf4j
public class PrimaryDataFromDb extends PrimaryDataTransfer {

    private static final long REPORT_RECORDS = 1000;
    private Progress progress = null;
    private long recordsDownloaded = -1;
    private long recordsTotal = -1;
    private long recordsPercent = -1;
    private final Tika tika = new Tika();
    private PrintWriter out = new PrintWriter(System.out, true);

    /** Sets the writer for user-facing progress output. Defaults to {@code System.out}. */
    public void setOut(PrintWriter out) {
        this.out = out;
    }


    private PrimaryDataFromDb(Connection connection, Archive archive) {
        super(connection, archive, null, true, true, true);
    }

    /**
     * Factory method to create an instance of {@link PrimaryDataFromDb}
     *
     * @param connection    database connection.
     * @param archive SIARD archive.
     * @return new instance of PrimaryDataFromDb.
     */
    public static PrimaryDataFromDb newInstance(Connection connection, Archive archive) {
        return new PrimaryDataFromDb(connection, archive);
    }

    /**
     * download primary data.
     *
     * @param progress receives progress notifications and sends cancel
     *                 requests.
     * @throws IOException  if an I/O error occurred.
     * @throws SQLException if a database error occurred.
     */
    public void download(Progress progress) throws IOException, SQLException {

        LOG.info("Start primary data download to archive {}",
                 this._archive.getFile()
                              .getAbsoluteFile());

        out.println("\r\nPrimary Data");
        this.progress = progress;
        /* determine total number of records in the database */
        recordsTotal = 0;
        for (int iSchema = 0; iSchema < _archive.getSchemas().size(); iSchema++) {
            Schema schema = _archive.getSchemas().get(iSchema);
            for (int iTable = 0; iTable < schema.getTables().size(); iTable++) {
                recordsTotal = recordsTotal + schema.getTables().get(iTable)
                                                    .getMetaTable()
                                                    .getRows();
            }
        }
        recordsPercent = (recordsTotal + 99) / 100;
        recordsDownloaded = 0;
        /* now download */
        for (int iSchema = 0; (iSchema < _archive.getSchemas().size()) && (!cancelRequested()); iSchema++) {
            getSchema(_archive.getSchemas().get(iSchema));
        }
        if (cancelRequested())
            throw new IOException("\r\nDownload of primary data cancelled!");
        out.println("\r\nDownload terminated successfully.");
        _conn.rollback();

        LOG.info("Primary data download finished");
    }

    /**
     * increment the number of records downloaded, issuing a notification,
     * when a percent is reached.
     */
    private void incDownloaded() {
        recordsDownloaded++;
        if ((progress != null) && (recordsTotal > 0) && ((recordsDownloaded % recordsPercent) == 0)) {
            int iPercent = (int) ((100 * recordsDownloaded) / recordsTotal);
            progress.notifyProgress(iPercent);
        }
    }

    /**
     * check if cancel was requested.
     *
     * @return true, if cancel was requested.
     */
    private boolean cancelRequested() {
        if (progress != null && progress.cancelRequested()) {
            LOG.info("Cancel downloading of primary data because of request");
            return true;
        }
        return false;
    }

    private void setValue(Cell cell, Object oValue, MimeTypeHandler mimeTypeHandler) throws IOException, SQLException {
        if (cell.getMetaColumn()
                .getTypeOriginal()
                .equals("\"ROWID\"")) return;
        setValue((Value) cell, oValue, mimeTypeHandler);
    }

    private void setValue(Value value, Object objectValue, MimeTypeHandler mimeTypeHandler)
            throws IOException, SQLException {

        if (objectValue == null)
            return;

        switch (objectValue) {
            case String s -> value.setString(s);
            case byte[] bytes -> {
                mimeTypeHandler.add(value, bytes);
                mimeTypeHandler.applyMimeType(value);
                value.setBytes(bytes);
            }
            case Boolean b -> value.setBoolean(b);
            case Short s -> value.setShort(s);
            case Integer i -> value.setInt(i);
            case Long l -> value.setLong(l);
            case BigInteger bi -> value.setBigInteger(bi);
            case BigDecimal bd -> value.setBigDecimal(bd);
            case Float f -> value.setFloat(f);
            case Double d -> value.setDouble(d);
            case Timestamp ts -> value.setTimestamp(ts);
            case Time time -> value.setTime(time);
            case Date date -> value.setDate(date);
            case Duration duration -> value.setDuration(duration);
            case Clob clob -> {
                // open the lob stream only once: some drivers (e.g. mssql-jdbc with
                // adaptive response buffering) discard streamed lob values after
                // the first stream has been consumed and closed
                BufferedReader reader = new BufferedReader(clob.getCharacterStream());
                mimeTypeHandler.add(value, reader);
                mimeTypeHandler.applyMimeType(value);
                value.setReader(reader);
                clob.free();
            }
            case SQLXML sqlXml -> {
                value.setReader(sqlXml.getCharacterStream());
                sqlXml.free();
            }
            case Blob blob -> {
                BufferedInputStream stream = new BufferedInputStream(blob.getBinaryStream());
                mimeTypeHandler.add(value, stream);
                mimeTypeHandler.applyMimeType(value);
                value.setInputStream(stream);
                blob.free();
            }
            case URL url -> value.setInputStream(url.openStream(), url.getPath());
            case Array array -> {
                Object[] ao = (Object[]) array.getArray();
                for (int iElement = 0; iElement < ao.length; iElement++) {
                    Value valueElement = value.getElement(iElement);
                    setValue(valueElement, ao[iElement], mimeTypeHandler);
                    mimeTypeHandler.applyMimeType(valueElement);
                }
                array.free();
            }
            case Struct struct -> {
                Object[] ao = struct.getAttributes();
                for (int iAttribute = 0; iAttribute < ao.length; iAttribute++) {
                    setValue(value.getAttribute(iAttribute), ao[iAttribute], mimeTypeHandler);
                }
            }
            default -> throw new SQLException(
                    "Invalid value type " + objectValue.getClass().getName() + " encountered!");
        }
    }

    /**
     * extract primary data of a record from the result set.
     *
     * @param rs     result set.
     * @param record record to be filled.
     * @throws IOException  if an I/O error occurred.
     * @throws SQLException if a database error occurred.
     */
    private void getTableRecord(ResultSet rs, TableRecord record, MimeTypeHandler mimeTypeHandler) throws IOException, SQLException {
        if (rs.getMetaData()
              .getColumnCount() != record.getCells())
            throw new IOException("Invalid number of result columns found!");
        for (int cellIndex = 0; cellIndex < record.getCells(); cellIndex++) {

            Cell cell = record.getCell(cellIndex);
            Object oValue = new ObjectValueReader(rs, cell.getMetaColumn(), cellIndex + 1).read();
            setValue(cell, oValue, mimeTypeHandler);
        }
    }

    /**
     * download primary data of a table using a SELECT query for all
     * fields.
     *
     * @param table table.
     * @throws IOException  if an I/O error occurred.
     * @throws SQLException if a database error occurred.
     */
    private void getTable(Table table)
            throws IOException, SQLException {
        QualifiedId qiTable = new QualifiedId(null,
                                              table.getParentSchema()
                                                   .getMetaSchema()
                                                   .getName(),
                                              table.getMetaTable()
                                                   .getName());
        out.println("  Table: " + qiTable.format());
        long lRecord = 0;
        TableRecordRetainer rr = table.createTableRecords();
        ResultSet rs = openTable(table, null);
        Statement stmt = rs.getStatement();
        StopWatch sw = StopWatch.getInstance();
        sw.start();
        long lBytesStart = rr.getByteCount();

        MimeTypeHandler mimeTypeHandler = new MimeTypeHandler(tika);
        while (rs.next() && (!cancelRequested())) {
            TableRecord record = rr.create();
            getTableRecord(rs, record, mimeTypeHandler);
            rr.put(record);
            mimeTypeHandler.clearIndividualMimeTypes();
            lBytesStart = logTableRecordProgress(lRecord++, sw, rr, lBytesStart);
            incDownloaded();
        }

        mimeTypeHandler.applyColumnMimeType(table);

        out.println("    Record " + lRecord + " (" + sw.formatRate(rr.getByteCount() - lBytesStart,
                                                                          sw.stop()) + " kB/s)");
        out.println("    Total: " + StopWatch.formatLong(lRecord) + " records (" + StopWatch.formatLong(rr.getByteCount()) + " bytes in " + sw.formatMs() + " ms)");
        if (!rs.isClosed())
            rs.close();
        if (!stmt.isClosed())
            stmt.close();
        rr.close();

        LOG.debug("All data of table '{}.{}' successfully downloaded",
                  qiTable.getSchema(),
                  qiTable.getName());
    }

    private long logTableRecordProgress(long lRecord, StopWatch sw, TableRecordRetainer rr, long lBytesStart) {
        if ((lRecord % REPORT_RECORDS) == 0) {
            out.println("    Record " + lRecord + " (" + sw.formatRate(rr.getByteCount() - lBytesStart,
                                                                              sw.stop()) + " kB/s)");
            lBytesStart = rr.getByteCount();
            sw.start();
        }
        return lBytesStart;
    }


    /**
     * download primary data of a schema.
     *
     * @param schema schema
     * @throws IOException  if an I/O error occurred.
     * @throws SQLException if a database error occurred.
     */
    private void getSchema(Schema schema)
            throws IOException, SQLException {

        for (int iTable = 0; (iTable < schema.getTables().size()) && (!cancelRequested()); iTable++) {
            Table table = schema.getTables().get(iTable);
            getTable(table);
        }

        LOG.debug("All data of schema '{}' successfully downloaded", schema.getMetaSchema()
                                                                           .getName());
    }

}