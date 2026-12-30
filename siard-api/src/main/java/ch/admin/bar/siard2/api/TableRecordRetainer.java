/*======================================================================
RecordRetainer absorbs records of a table.
Application : SIARD 2.0
Description : RecordRetainer absorbs records of a table. 
------------------------------------------------------------------------
Copyright  : Swiss Federal Archives, Berne, Switzerland, 2016
Created    : 31.08.2017, Hartwig Thomas, Enter AG, Rüti ZH
======================================================================*/
package ch.admin.bar.siard2.api;

import java.io.IOException;
import java.util.function.BooleanSupplier;


/**
 * RecordRetainer absorbs records of a table.
 *
 */
public interface TableRecordRetainer {

    /**
     * create an (empty) record with the current record number.
     *
     * @return empty record
     * @throws IOException if an I/O error occurred.
     */
    TableRecord create() throws IOException;

    /**
     * write the next record.
     *
     * @param tableRecord record to be retained.
     * @throws IOException if an I/O error occurred.
     */
    void put(TableRecord tableRecord) throws IOException;

    /**
     * close the Retainer.
     *
     * @throws IOException if an I/O error occurred.
     */
    void close() throws IOException;

    /**
     * As {@link #close()}, but copying the large objects into the archive, which can take long, can be cancelled. The
     * archive is then incomplete.
     *
     * @param cancelRequested asked again and again while the large objects are copied
     * @throws IOException if an I/O error occurred or the copying was cancelled.
     */
    void close(BooleanSupplier cancelRequested) throws IOException;

    /**
     * Closes the retainer of a table that is given up, for example after a cancel: as {@link #close}, but the large
     * objects are deleted instead of copied into the archive, which can take long. The archive is then incomplete.
     *
     * @throws IOException if an I/O error occurred.
     */
    void discard() throws IOException;

    /**
     * get number of records already retained.
     *
     * @return index of next record.
     */
    long getPosition();

    /**
     * get byte count already written to XML.
     *
     * @return byte count written to XML.
     */
    long getByteCount();

} 
