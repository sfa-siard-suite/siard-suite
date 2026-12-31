/*== MetaUserImpl.java =================================================
MetaUserImpl implements the interface MetaUser.
Application : SIARD 2.0
Description : MetaUserImpl implements the interface MetaUser.
------------------------------------------------------------------------
Copyright  : Swiss Federal Archives, Berne, Switzerland, 2016
Created    : 24.06.2016, Hartwig Thomas, Enter AG, Rüti ZH
======================================================================*/
package ch.admin.bar.siard2.api.meta;

import ch.admin.bar.siard2.api.MetaData;
import ch.admin.bar.siard2.api.MetaUser;
import ch.admin.bar.siard2.api.generated.UserType;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.enterag.utils.DU;
import ch.enterag.utils.SU;
import ch.enterag.utils.xml.XU;

import java.io.IOException;

public class MetaUserImpl extends MetaSearchImpl implements MetaUser {

    private final MetaData parentMetaData;
    private final UserType userType;

    MetaUserImpl(MetaData parentMetaData, UserType userType) {
        this.parentMetaData = parentMetaData;
        this.userType = userType;
    }

    @Override
    public MetaData getParentMetaData() {
        return parentMetaData;
    }

    public void setTemplate(UserType userTypeTemplate) {
        if (SU.isNotEmpty(getDescription())) return;
        setDescription(XU.fromXml(userTypeTemplate.getDescription()));
    }

    @Override
    public String getName() {
        return XU.fromXml(userType.getName());
    }

    @Override
    public void setDescription(String description) {
        if (!getArchive().isMetaDataDifferent(getDescription(), description)) return;
        userType.setDescription(XU.toXml(description));
    }

    @Override
    public String getDescription() {
        return XU.fromXml(userType.getDescription());
    }

    @Override
    public String[] getSearchElements(DU du) throws IOException {
        return new String[] {
            getName(),
            getDescription()
        };
    }

    @Override
    public String toString() {
        return getName();
    }

    private ArchiveImpl getArchive() {
        return (ArchiveImpl) getParentMetaData().getArchive();
    }

} 
