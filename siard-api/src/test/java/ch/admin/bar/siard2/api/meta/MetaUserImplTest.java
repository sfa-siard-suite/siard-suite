package ch.admin.bar.siard2.api.meta;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.*;

import java.io.IOException;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import ch.admin.bar.siard2.api.MetaData;
import ch.admin.bar.siard2.api.generated.UserType;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;

public class MetaUserImplTest {

    private MetaUserImpl metaUser; // class under test

    private final UserType userType = new UserType();

    private final ArchiveImpl archive = mock(ArchiveImpl.class);
    private final MetaData metaData = mock(MetaData.class);

    @BeforeEach
    void setup() {
        when(metaData.getArchive()).thenReturn(archive);
        // the real change tracking, so that tests can check its result
        when(archive.isMetaDataDifferent(any(), any())).thenCallRealMethod();
        when(archive.isMetaDataUnchanged()).thenCallRealMethod();
        metaUser = (MetaUserImpl) MetaUserImpl.newInstance(metaData, userType);
    }

    // --- reading ---

    @Test
    void shouldGetParentMetaData() {
        assertSame(metaData, metaUser.getParentMetaData());
    }

    @Test
    void shouldUseNameAsLabel() {
        // given
        userType.setName("john\\u0020doe");

        // when // then
        assertEquals("john doe", metaUser.getName());
        assertEquals("john doe", metaUser.toString());
    }

    @Test
    void shouldGetSearchElements_inInterfaceOrder() throws IOException {
        // given
        userType.setName("john");
        userType.setDescription("The administrator");

        // when
        String[] searchElements = metaUser.getSearchElements(null);

        // then
        assertArrayEquals(new String[]{"john", "The administrator"}, searchElements);
    }

    // --- description ---

    @Test
    void shouldReturnNull_descriptionNotSet() {
        assertNull(metaUser.getDescription());
    }

    @Test
    void shouldSetDescription_marksMetadataAsModified() {
        // when
        metaUser.setDescription("The administrator");

        // then
        assertEquals("The administrator", metaUser.getDescription());
        assertFalse(archive.isMetaDataUnchanged());
    }

    @Test
    void shouldSetDescription_escapesText() {
        // when
        metaUser.setDescription("a\\b");

        // then
        assertEquals("a\\u005Cb", userType.getDescription());
        assertEquals("a\\b", metaUser.getDescription());
    }

    @Test
    void shouldSetDescription_sameValueDoesNotMarkMetadataAsModified() {
        // given
        userType.setDescription("The administrator");

        // when
        metaUser.setDescription("The administrator");

        // then
        assertTrue(archive.isMetaDataUnchanged());
    }

    @Test
    void shouldSetTemplate_fillsMissingDescription() {
        // given
        UserType template = new UserType();
        template.setDescription("From\\u005Ctemplate");

        // when
        metaUser.setTemplate(template);

        // then
        assertEquals("From\\template", metaUser.getDescription());
    }

    @Test
    void shouldSetTemplate_keepsExistingDescription() {
        // given
        userType.setDescription("The administrator");
        UserType template = new UserType();
        template.setDescription("From template");

        // when
        metaUser.setTemplate(template);

        // then
        assertEquals("The administrator", metaUser.getDescription());
    }

}
