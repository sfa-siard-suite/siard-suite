/*== MetaForeignKey.java ===============================================
MetaForeignKey interface provides access to foreign key meta data.
Application : SIARD 2.0
Description : MetaForeignKey interface provides access to foreign key 
              meta data. 
------------------------------------------------------------------------
Copyright  : Swiss Federal Archives, Berne, Switzerland, 2016
Created    : 27.06.2016, Hartwig Thomas, Enter AG, Rüti ZH
======================================================================*/
package ch.admin.bar.siard2.api;

import java.io.IOException;
import java.util.List;


/**
 * A foreign key constraint of an archived table: its column pairs, the table they reference and
 * the match type and delete/update actions.
 * Wraps the {@code <foreignKey>} element of the archive's {@code metadata.xml}. Everything except
 * the description can only be changed while the archive is open for changes to its primary data.
 */
public interface MetaForeignKey extends MetaSearch {

    /**
     * Returns the table that owns this foreign key, i.e. the referencing table.
     * "Parent" refers to the metadata tree, not to the referenced table
     * (see {@link #getReferencedTable()}).
     */
    MetaTable getParentMetaTable();

    /**
     * return true, if the key has at least one reference.
     *
     * @return true if the key has at least one reference.
     */
    boolean isValid();

    /**
     * get name of meta foreign key
     *
     * @return name of foreign key
     */
    String getName();

    /**
     * set schema referenced by foreign key.
     * Can only be set if the SIARD archive is open for modification
     * of primary data.
     *
     * @param referencedSchema schema referenced by foreign key.
     * @throws IOException if the value could not be set.
     */
    void setReferencedSchema(String referencedSchema) throws IOException;

    /**
     * get schema referenced by foreign key.
     *
     * @return schema referenced by foreign key.
     */
    String getReferencedSchema();

    /**
     * set table referenced by foreign key.
     * Can only be set if the SIARD archive is open for modification
     * of primary data.
     *
     * @param referencedTable table referenced by foreign key.
     * @throws IOException if the value could not be set.
     */
    void setReferencedTable(String referencedTable) throws IOException;

    /**
     * get table referenced by foreign key.
     *
     * @return table referenced by foreign key.
     */
    String getReferencedTable();

    /**
     * get all columns of the foreign key references as a read-only list in index order.
     *
     * @return columns of the foreign key references, empty if there are none.
     */
    List<String> getColumns();

    /**
     * get all referenced columns of the foreign key references as a read-only list in index order.
     *
     * @return referenced columns of the foreign key references, empty if there are none.
     */
    List<String> getReferencedColumns();

    /**
     * add a reference to the foreign key.
     * A reference can only be added if the SIARD archive is open for modification
     * of primary data.
     *
     * @param column     column of the reference.
     * @param referenced referenced column of the reference.
     * @throws IOException if the value could not be set.
     */
    void addReference(String column, String referenced) throws IOException;

    /**
     * return the column names as a comma-separated string.
     *
     * @return column names.
     */
    String getColumnsString();

    /**
     * return the referenced column names as a comma-separated string.
     *
     * @return referenced column names.
     */
    String getReferencesString();

    /**
     * set match type of foreign key.
     * Can only be set if the SIARD archive is open for modification
     * of primary data.
     *
     * @param matchType match type (FULL, PARTIAL, or SIMPLE).
     * @throws IOException if the value could not be set.
     */
    void setMatchType(String matchType) throws IOException;

    /**
     * get Match type of foreign key.
     *
     * @return match type of foreign key.
     */
    String getMatchType();

    /**
     * set ON DELETE action (CASCADE, SET NULL, SET DEFAULT, RESTRICT, or
     * NO ACTION) of foreign key.
     * Can only be set if the SIARD archive is open for modification
     * of primary data.
     *
     * @param deleteAction ON DELETE action (CASCADE, SET NULL, SET DEFAULT,
     *                      RESTRICT, or NO ACTION).
     * @throws IOException if the value could not be set.
     */
    void setDeleteAction(String deleteAction) throws IOException;

    /**
     * get ON DELETE action of foreign key.
     *
     * @return ON DELETE action of foreign key.
     */
    String getDeleteAction();

    /**
     * set ON UPDATE action (CASCADE, SET NULL, SET DEFAULT, RESTRICT, or
     * NO ACTION) of foreign key.
     * Can only be set if the SIARD archive is open for modification
     * of primary data.
     *
     * @param updateAction ON UPDATE action (CASCADE, SET NULL, SET DEFAULT,
     *                      RESTRICT, or NO ACTION).
     * @throws IOException if the value could not be set.
     */
    void setUpdateAction(String updateAction) throws IOException;

    /**
     * get ON UPDATE action of foreign key.
     *
     * @return ON UPDATE action of foreign key.
     */
    String getUpdateAction();

    /**
     * set description of the foreign key's meaning and content.
     *
     * @param description description of the foreign key's meaning and content.
     */
    void setDescription(String description);

    /**
     * get description of the foreign key's meaning and content.
     *
     * @return description of the foreign key's meaning and content.
     */
    String getDescription();

} 
