package ch.admin.bar.siardsuite.localwebapp.archiving;

import ch.admin.bar.siard2.api.MetaData;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

/** What the user entered on the metadata page; an absent value stays as a new archive has it (design D1). */
@Schema(description = "The metadata the user entered or changed")
public record EnteredMetadata(
        String description,
        @Schema(required = true) String dataOwner,
        @Schema(required = true) String dataOriginTimespan,
        String archiver,
        String archiverContact) {

    void applyTo(MetaData metaData) {
        metaData.setDataOwner(dataOwner);
        metaData.setDataOriginTimespan(dataOriginTimespan);
        if (description != null) {
            metaData.setDescription(description);
        }
        if (archiver != null) {
            metaData.setArchiver(archiver);
        }
        if (archiverContact != null) {
            metaData.setArchiverContact(archiverContact);
        }
    }
}
