package ch.admin.bar.siardsuite.webcore.web;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class FetchMetadataTest {

    @Test
    void ownPagesUserNavigationAndNonBrowserClientsPass() {
        assertTrue(FetchMetadata.isFromOwnPage(null));
        assertTrue(FetchMetadata.isFromOwnPage("same-origin"));
        assertTrue(FetchMetadata.isFromOwnPage("none"));
    }

    @Test
    void otherPagesAreRefused() {
        assertFalse(FetchMetadata.isFromOwnPage("same-site"));
        assertFalse(FetchMetadata.isFromOwnPage("cross-site"));
    }
}
