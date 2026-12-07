/*== MetaSchema.java ===================================================
MetaSchema interface provides access to schema meta data.
Application : SIARD 2.0
Description : MetaSchema interface provides access to schema meta data.
------------------------------------------------------------------------
Copyright  : Swiss Federal Archives, Berne, Switzerland, 2016
Created    : 27.06.2016, Hartwig Thomas, Enter AG, Rüti ZH
======================================================================*/
package ch.admin.bar.siard2.api;

import java.io.IOException;
import java.util.List;
import java.util.stream.IntStream;


/**
 * MetaSchema interface provides access to schema meta data.
 *
 */
public interface MetaSchema
        extends MetaSearch {
    /**
     * return the meta data on the archive level.
     *
     * @return meta data on the archive level.
     */
    MetaData getParentMetaData();

    /**
     * return the associated schema instance to which these meta data belong.
     *
     * @return associated schema instance.
     */
    Schema getSchema();

    /**
     * return true, if the schema meta data is valid.
     *
     * @return true, if the schema meta data is valid.
     */
    boolean isValid();
  

    /**
     * get schema name.
     *
     * @return schema name.
     */
    String getName();


    /**
     * get schema folder.
     *
     * @return schema folder.
     */
    String getFolder();

    /**
     * set description of the schema.
     *
     * @param sDescription description of the schema.
     */
    void setDescription(String sDescription);

    /**
     * get description of the schema.
     *
     * @return description of the schema.
     */
    String getDescription();
  

    /**
     * get number of table meta data entries.
     *
     * @return number of table meta data entries.
     * @deprecated use {@link #getMetaTableList()} instead.
     */
    @Deprecated(forRemoval = true)
    int getMetaTables();

    /**
     * get the table meta data with the given index.
     *
     * @param iTable index of table meta data.
     * @return table meta data.
     * @deprecated use {@link #getMetaTableList()} instead.
     */
    @Deprecated(forRemoval = true)
    MetaTable getMetaTable(int iTable);

    /**
     * get all table meta data entries as an unmodifiable list in index order.
     *
     * @return table meta data entries, empty if there are none.
     */
    default List<MetaTable> getMetaTableList() {
        return IntStream.range(0, getMetaTables()).mapToObj(this::getMetaTable).toList();
    }

    /**
     * get the table meta data with the given name.
     *
     * @param sName name of table.
     * @return table meta data.
     */
    MetaTable getMetaTable(String sName);

    /**
     * get number of view meta data entries.
     *
     * @return number of view meta data entries.
     * @deprecated use {@link #getMetaViewList()} instead.
     */
    @Deprecated(forRemoval = true)
    int getMetaViews();

    /**
     * get the view meta data with the given index.
     *
     * @param iView index of view meta data.
     * @return view meta data.
     * @deprecated use {@link #getMetaViewList()} instead.
     */
    @Deprecated(forRemoval = true)
    MetaView getMetaView(int iView);

    /**
     * get all view meta data entries as an unmodifiable list in index order.
     *
     * @return view meta data entries, empty if there are none.
     */
    default List<MetaView> getMetaViewList() {
        return IntStream.range(0, getMetaViews()).mapToObj(this::getMetaView).toList();
    }

    /**
     * get the view meta data with the given name.
     *
     * @param sName name of view.
     * @return view meta data.
     */
    MetaView getMetaView(String sName);

    /**
     * add new view to meta data.
     * A new view can only be created if the SIARD archive is open for
     * modification of primary data.
     *
     * @param sName name of the new view.
     * @return view meta data.
     * @throws IOException if new user could be created.
     */
    MetaView createMetaView(String sName)
            throws IOException;

    /**
     * remove a view from the meta data.
     * a view can only be removed if the SIARD archive is open for
     * modification of primary data.
     *
     * @param mv view meta data to be removed.
     * @return true, if view meta data could be removed.
     * @throws IOException if schema did not fulfill the conditions.
     */
    boolean removeMetaView(MetaView mv)
            throws IOException;

    /**
     * get number of routine meta data entries.
     *
     * @return number of routine meta data entries.
     * @deprecated use {@link #getMetaRoutineList()} instead.
     */
    @Deprecated(forRemoval = true)
    int getMetaRoutines();

    /**
     * get the routine meta data with the given index.
     *
     * @param iRoutine index of routine meta data.
     * @return routine meta data.
     * @deprecated use {@link #getMetaRoutineList()} instead.
     */
    @Deprecated(forRemoval = true)
    MetaRoutine getMetaRoutine(int iRoutine);

    /**
     * get all routine meta data entries as an unmodifiable list in index order.
     *
     * @return routine meta data entries, empty if there are none.
     */
    default List<MetaRoutine> getMetaRoutineList() {
        return IntStream.range(0, getMetaRoutines()).mapToObj(this::getMetaRoutine).toList();
    }

    /**
     * get the routine meta data with the given specific name.
     *
     * @param sSpecificName name of routine.
     * @return routine meta data.
     */
    MetaRoutine getMetaRoutine(String sSpecificName);

    /**
     * add new routine to meta data.
     * A new routine can only be created if the SIARD archive is open for
     * modification of primary data.
     *
     * @param sName name of the new routine.
     * @return routine meta data.
     * @throws IOException if new user could be created.
     */
    MetaRoutine createMetaRoutine(String sName)
            throws IOException;

    /**
     * get number of type meta data entries.
     *
     * @return number of type meta data entries.
     * @deprecated use {@link #getMetaTypeList()} instead.
     */
    @Deprecated(forRemoval = true)
    int getMetaTypes();

    /**
     * get the type meta data with the given index.
     *
     * @param iType index of type meta data.
     * @return type meta data.
     * @deprecated use {@link #getMetaTypeList()} instead.
     */
    @Deprecated(forRemoval = true)
    MetaType getMetaType(int iType);

    /**
     * get all type meta data entries as an unmodifiable list in index order.
     *
     * @return type meta data entries, empty if there are none.
     */
    default List<MetaType> getMetaTypeList() {
        return IntStream.range(0, getMetaTypes()).mapToObj(this::getMetaType).toList();
    }

    /**
     * get the type meta data with the given name.
     *
     * @param sName name of type.
     * @return type meta data.
     */
    MetaType getMetaType(String sName);

    /**
     * add new type to meta data.
     * A new type can only be created if the SIARD archive is open for
     * modification of primary data.
     *
     * @param sName name of the new type.
     * @return type meta data.
     * @throws IOException if new user could be created.
     */
    MetaType createMetaType(String sName)
            throws IOException;

} 
