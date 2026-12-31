/*== MetaUniqueKeyImpl.java =========================================
MetaUniqueKeyImpl implements the interface MetaUniqueKey.
Application : SIARD 2.0
Description : MetaUniqueKeyImpl implements the interface MetaUniqueKey.
------------------------------------------------------------------------
Copyright  : Swiss Federal Archives, Berne, Switzerland, 2016
Created    : 27.06.2016, Hartwig Thomas, Enter AG, Rüti ZH
======================================================================*/
package ch.admin.bar.siard2.api.meta;

import ch.admin.bar.siard2.api.MetaTable;
import ch.admin.bar.siard2.api.MetaUniqueKey;
import ch.admin.bar.siard2.api.generated.UniqueKeyType;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.enterag.utils.DU;
import ch.enterag.utils.SU;
import ch.enterag.utils.xml.XU;
import java.io.IOException;
import java.util.List;

public class MetaUniqueKeyImpl extends MetaSearchImpl implements MetaUniqueKey {

    private final MetaTable parentMetaTable;
    private final UniqueKeyType uniqueKeyType;

    MetaUniqueKeyImpl(MetaTable parentMetaTable, UniqueKeyType uniqueKeyType) {
        this.parentMetaTable = parentMetaTable;
        this.uniqueKeyType = uniqueKeyType;
    }

    @Override
    public MetaTable getParentMetaTable() {
        return parentMetaTable;
    }

    @Override
    public boolean isValid() {
        return countColumns() > 0;
    }

    public void setTemplate(UniqueKeyType uniqueKeyTemplate) {
        if (SU.isNotEmpty(getDescription())) return;
        setDescription(XU.fromXml(uniqueKeyTemplate.getDescription()));
    }

    @Override
    public String getName() {
        return XU.fromXml(uniqueKeyType.getName());
    }

    @Override
    public List<String> getColumns() {
        return new IndexedList<>(this::countColumns, this::getColumn);
    }

    @Override
    public void addColumn(String column) throws IOException {
        ArchiveImpl archive = getArchive();
        if (!archive.canModifyPrimaryData()) throw new IOException("Column cannot be set! The archive is not open for changes to its primary data.");
        uniqueKeyType.getColumn().add(XU.toXml(column));
        archive.isMetaDataDifferent(null, column); // marks the metadata as modified
    }

    @Override
    public String getColumnsString() {
        return String.join(", ", getColumns());
    }

    @Override
    public void setDescription(String description) {
        if (!getArchive().isMetaDataDifferent(getDescription(), description)) return;
        uniqueKeyType.setDescription(XU.toXml(description));
    }

    @Override
    public String getDescription() {
        return XU.fromXml(uniqueKeyType.getDescription());
    }

    @Override
    public String[] getSearchElements(DU du) throws IOException {
        return new String[] { getName(), getColumnsString(), getDescription() };
    }

    @Override
    public String toString() {
        if (this == getParentMetaTable().getMetaPrimaryKey()) return "primary key";
        return getName();
    }

    private ArchiveImpl getArchive() {
        return (ArchiveImpl) getParentMetaTable()
            .getTable()
            .getParentSchema()
            .getParentArchive();
    }

    private int countColumns() {
        return uniqueKeyType.getColumn().size();
    }

    private String getColumn(int index) {
        return XU.fromXml(uniqueKeyType.getColumn().get(index));
    }
}
