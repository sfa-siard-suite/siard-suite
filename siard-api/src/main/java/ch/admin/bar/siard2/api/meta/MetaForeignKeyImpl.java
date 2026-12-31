/*== MetaForeignKeyImpl.java ===========================================
MetaForeignKeyImpl implements the interface MetaForeignKey.
Application : SIARD 2.0
Description : MetaForeignKeyImpl implements the interface MetaForeignKey.
------------------------------------------------------------------------
Copyright  : Swiss Federal Archives, Berne, Switzerland, 2016-2026
Created    : 27.06.2016, Hartwig Thomas, Enter AG, Rüti ZH
======================================================================*/
package ch.admin.bar.siard2.api.meta;

import java.util.List;
import java.util.Optional;

import ch.admin.bar.siard2.api.MetaForeignKey;
import ch.admin.bar.siard2.api.MetaTable;
import ch.admin.bar.siard2.api.generated.*;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.enterag.utils.DU;
import ch.enterag.utils.SU;
import ch.enterag.utils.xml.XU;

import java.io.IOException;

public class MetaForeignKeyImpl extends MetaSearchImpl implements MetaForeignKey {

    private final MetaTable parentMetaTable; // the table that owns the foreign key - actually the referencing table

    private final ForeignKeyType foreignKeyType;

    MetaForeignKeyImpl(MetaTable parentMetaTable, ForeignKeyType foreignKeyType) {
        this.parentMetaTable = parentMetaTable;
        this.foreignKeyType = foreignKeyType;
    }

    @Override
    public MetaTable getParentMetaTable() {
        return parentMetaTable;
    }

    @Override
    public boolean isValid() {
        return countReferences() > 0;
    }

    public void setTemplate(ForeignKeyType foreignKeyTypeTemplate) {
        if (!SU.isNotEmpty(getDescription())) {
            setDescription(XU.fromXml(foreignKeyTypeTemplate.getDescription()));
        }
    }

    @Override
    public String getName() {
        return XU.fromXml(foreignKeyType.getName());
    }


    @Override
    public void setReferencedSchema(String referencedSchema) throws IOException {
        ArchiveImpl archive = getArchive();
        if (!archive.canModifyPrimaryData()) throw new IOException("Referenced schema cannot be set! The archive is not open for changes to its primary data.");
        if (archive.isMetaDataDifferent(getReferencedSchema(), referencedSchema)) {
            foreignKeyType.setReferencedSchema(XU.toXml(referencedSchema));
        }
    }

    @Override
    public String getReferencedSchema() {
        return XU.fromXml(foreignKeyType.getReferencedSchema());
    }

    @Override
    public void setReferencedTable(String referencedTable) throws IOException {
        ArchiveImpl archive = getArchive();
        if (!archive.canModifyPrimaryData()) throw new IOException("Referenced table cannot be set! The archive is not open for changes to its primary data.");
        if (archive.isMetaDataDifferent(getReferencedTable(), referencedTable)) {
            foreignKeyType.setReferencedTable(XU.toXml(referencedTable));
            if (getReferencedSchema() == null)
                setReferencedSchema(getParentMetaTable().getParentMetaSchema()
                                                        .getName());
        }
    }

    @Override
    public String getReferencedTable() {
        return XU.fromXml(foreignKeyType.getReferencedTable());
    }

    @Override
    public List<String> getColumns() {
        return new IndexedList<>(this::countReferences, this::getColumn);
    }

    @Override
    public List<String> getReferencedColumns() {
        return new IndexedList<>(this::countReferences, this::getReferenced);
    }

    @Override
    public void addReference(String column, String referenced) throws IOException {
        ArchiveImpl archive = getArchive();

        if (!archive.canModifyPrimaryData()) throw new IOException("Reference cannot be set! The archive is not open for changes to its primary data.");

        ReferenceType referenceType = new ReferenceType();
        referenceType.setColumn(XU.toXml(column));
        referenceType.setReferenced(XU.toXml(referenced));
        foreignKeyType.getReference().add(referenceType);
        archive.isMetaDataDifferent(null, referenceType); // do not delete this line! isMetaDataDifferent performs a side effect!
    }

    @Override
    public String getColumnsString() {
        return String.join(", ", getColumns());
    }

    @Override
    public String getReferencesString() {
        return String.join(", ", getReferencedColumns());
    }

    @Override
    public void setMatchType(String matchType) throws IOException {
        ArchiveImpl archive = getArchive();
        if (!archive.canModifyPrimaryData()) throw new IOException("Match type cannot be set! The archive is not open for changes to its primary data.");

        MatchTypeType matchTypeType = parseMatchType(matchType);
        if (archive.isMetaDataDifferent(foreignKeyType.getMatchType(), matchTypeType)) {
            foreignKeyType.setMatchType(matchTypeType);
        }
    }

    private static MatchTypeType parseMatchType(String matchType) {
        try {
            return MatchTypeType.fromValue(matchType.toUpperCase().trim());
        } catch (IllegalArgumentException iae) {
            throw new IllegalArgumentException(
                "Invalid match type! (Match type must be \"FULL\", \"PARTIAL\" or \"SIMPLE\"!)", iae);
        }
    }

    @Override
    public String getMatchType() {
        return Optional.ofNullable(foreignKeyType.getMatchType()).map(MatchTypeType::value).orElse(null);
    }

    @Override
    public void setDeleteAction(String deleteAction) throws IOException {
        ArchiveImpl archive = getArchive();
        if (!archive.canModifyPrimaryData()) throw new IOException("Referential action cannot be set! The archive is not open for changes to its primary data.");
        ReferentialActionType rat = parseReferentialAction(deleteAction);
        if (archive.isMetaDataDifferent(foreignKeyType.getDeleteAction(), rat)) {
            foreignKeyType.setDeleteAction(rat);
        }
    }


    @Override
    public String getDeleteAction() {
        return Optional.ofNullable(foreignKeyType.getDeleteAction()).map(ReferentialActionType::value).orElse(null);
    }


    @Override
    public void setUpdateAction(String updateAction) throws IOException {
        ArchiveImpl archive = getArchive();
        if (!archive.canModifyPrimaryData()) throw new IOException("Referential action cannot be set! The archive is not open for changes to its primary data.");
        ReferentialActionType rat = parseReferentialAction(updateAction);
        if (archive.isMetaDataDifferent(foreignKeyType.getUpdateAction(), rat)) {
            foreignKeyType.setUpdateAction(rat);
        }
    }

    private static ReferentialActionType parseReferentialAction(String action) {
        try {
            return ReferentialActionType.fromValue(action.toUpperCase().trim());
        } catch (IllegalArgumentException iae) {
            throw new IllegalArgumentException(
              "Invalid referential action! (Referential action must be \"CASCADE\", \"SET NULL\", \"SET DEFAULT\", \"RESTRICT\" or \"NO ACTION\"!)", iae);
        }
    }

    @Override
    public String getUpdateAction() {
        return Optional.ofNullable(foreignKeyType.getUpdateAction()).map(ReferentialActionType::value).orElse(null);
    }


    @Override
    public void setDescription(String description) {
        if (getArchive().isMetaDataDifferent(getDescription(), description)) {
            foreignKeyType.setDescription(XU.toXml(description));
        }
    }

    @Override
    public String getDescription() {
        return XU.fromXml(foreignKeyType.getDescription());
    }

    @Override
    public String[] getSearchElements(DU dateUtils) throws IOException {
        return new String[] {
                getName(),
                getColumnsString(),
                getReferencedSchema(),
                getReferencedTable(),
                getReferencesString(),
                getMatchType(),
                getDeleteAction(),
                getUpdateAction(),
                getDescription()
        };
    }

    /**
     * toString() returns the name of the foreign key which is to be
     * displayed as the label of the foreign key node of the tree
     * displaying the archive.
     */
    @Override
    public String toString() {
        return getName();
    }

    private ArchiveImpl getArchive() {
        return (ArchiveImpl) getParentMetaTable().getTable()
                                                 .getParentSchema()
                                                 .getParentArchive();
    }

    private int countReferences() {
        return foreignKeyType.getReference()
                   .size();
    }

    private String getColumn(int index) {
        return XU.fromXml(foreignKeyType.getReference()
                              .get(index)
                              .getColumn());
    }

    private String getReferenced(int index) {
        return XU.fromXml(foreignKeyType.getReference()
                              .get(index)
                              .getReferenced());
    }
}
