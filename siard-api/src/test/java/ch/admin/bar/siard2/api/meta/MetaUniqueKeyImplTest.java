package ch.admin.bar.siard2.api.meta;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.*;

import java.io.IOException;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import ch.admin.bar.siard2.api.MetaTable;
import ch.admin.bar.siard2.api.generated.UniqueKeyType;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;

public class MetaUniqueKeyImplTest {

    private MetaUniqueKeyImpl metaUniqueKey; // class under test

    private final UniqueKeyType uniqueKeyType = new UniqueKeyType();

    private final ArchiveImpl archive = mock(ArchiveImpl.class); // not open for changes to its primary data by default
    private final MetaTable metaTable = mock(MetaTable.class, RETURNS_DEEP_STUBS);

    @BeforeEach
    void setup() {
        when(metaTable.getTable().getParentSchema().getParentArchive()).thenReturn(archive);
        // the real change tracking, so that tests can check its result
        when(archive.isMetaDataDifferent(any(), any())).thenCallRealMethod();
        when(archive.isMetaDataUnchanged()).thenCallRealMethod();
        metaUniqueKey = (MetaUniqueKeyImpl) MetaUniqueKeyImpl.newInstance(metaTable, uniqueKeyType);
    }

    // --- reading ---

    @Test
    void shouldGetParentMetaTable() {
        assertSame(metaTable, metaUniqueKey.getParentMetaTable());
    }

    @Test
    void shouldGetSearchElements_inInterfaceOrder() throws IOException {
        // given
        uniqueKeyType.setName("uk_customer");
        uniqueKeyType.getColumn().addAll(List.of("customer_id", "country"));
        uniqueKeyType.setDescription("The customer");

        // when
        String[] searchElements = metaUniqueKey.getSearchElements(null);

        // then
        assertArrayEquals(new String[]{"uk_customer", "customer_id, country", "The customer"}, searchElements);
    }

    @Test
    void shouldUseNameAsLabel_candidateKey() {
        // given
        uniqueKeyType.setName("uk\\u0020customer");

        // when // then
        assertEquals("uk customer", metaUniqueKey.getName());
        assertEquals("uk customer", metaUniqueKey.toString());
    }

    @Test
    void shouldUseFixedLabel_primaryKey() {
        // given
        uniqueKeyType.setName("pk_customer");
        when(metaTable.getMetaPrimaryKey()).thenReturn(metaUniqueKey);

        // when // then
        assertEquals("primary key", metaUniqueKey.toString());
    }

    // --- columns ---

    @Test
    void shouldBeValid_onlyWithColumns() {
        assertFalse(metaUniqueKey.isValid());

        uniqueKeyType.getColumn().add("customer_id");

        assertTrue(metaUniqueKey.isValid());
    }

    @Test
    void shouldJoinColumnsWithComma_noColumns() {
        assertEquals("", metaUniqueKey.getColumnsString());
    }

    @Test
    void shouldJoinColumnsWithComma_singleColumn() {
        // given
        uniqueKeyType.getColumn().add("customer_id");

        // when // then
        assertEquals("customer_id", metaUniqueKey.getColumnsString());
    }

    @Test
    void shouldJoinColumnsWithComma() {
        // given
        uniqueKeyType.getColumn().addAll(List.of("customer_id", "country"));

        // when // then
        assertEquals("customer_id, country", metaUniqueKey.getColumnsString());
    }

    @Test
    void shouldAddColumn_marksMetadataAsModified() throws IOException {
        // given
        givenWritableArchive();

        // when
        metaUniqueKey.addColumn("customer_id");

        // then
        assertEquals(List.of("customer_id"), metaUniqueKey.getColumns());
        assertFalse(archive.isMetaDataUnchanged());
    }

    @Test
    void shouldAddColumn_escapesText() throws IOException {
        // given
        givenWritableArchive();

        // when
        metaUniqueKey.addColumn("a\\b");

        // then
        assertEquals(List.of("a\\u005Cb"), uniqueKeyType.getColumn());
        assertEquals(List.of("a\\b"), metaUniqueKey.getColumns());
        assertEquals("a\\b", metaUniqueKey.getColumnsString());
    }

    @Test
    void shouldAddColumn_throwsIfPrimaryDataCannotBeModified() {
        // when
        assertThrows(IOException.class, () -> metaUniqueKey.addColumn("customer_id"));

        // then
        assertFalse(metaUniqueKey.isValid());
        assertTrue(archive.isMetaDataUnchanged());
    }

    // --- description ---

    @Test
    void shouldReturnNull_descriptionNotSet() {
        assertNull(metaUniqueKey.getDescription());
    }

    @Test
    void shouldSetDescription_evenIfPrimaryDataCannotBeModified() {
        // when
        metaUniqueKey.setDescription("a\\b");

        // then
        assertEquals("a\\u005Cb", uniqueKeyType.getDescription());
        assertEquals("a\\b", metaUniqueKey.getDescription());
        assertFalse(archive.isMetaDataUnchanged());
    }

    @Test
    void shouldSetDescription_sameValueDoesNotMarkMetadataAsModified() {
        // given
        uniqueKeyType.setDescription("The customer");

        // when
        metaUniqueKey.setDescription("The customer");

        // then
        assertTrue(archive.isMetaDataUnchanged());
    }

    @Test
    void shouldSetTemplate_fillsMissingDescription() {
        // given
        UniqueKeyType template = new UniqueKeyType();
        template.setDescription("From\\u005Ctemplate");

        // when
        metaUniqueKey.setTemplate(template);

        // then
        assertEquals("From\\template", metaUniqueKey.getDescription());
    }

    @Test
    void shouldSetTemplate_keepsExistingDescription() {
        // given
        uniqueKeyType.setDescription("The customer");
        UniqueKeyType template = new UniqueKeyType();
        template.setDescription("From template");

        // when
        metaUniqueKey.setTemplate(template);

        // then
        assertEquals("The customer", metaUniqueKey.getDescription());
    }

    // --- helpers ---

    private void givenWritableArchive() {
        when(archive.canModifyPrimaryData()).thenReturn(true);
    }

}
