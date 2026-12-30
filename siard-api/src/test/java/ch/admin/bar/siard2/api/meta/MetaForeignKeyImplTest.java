package ch.admin.bar.siard2.api.meta;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Named.named;
import static org.mockito.Mockito.*;

import java.io.IOException;
import java.util.List;
import java.util.stream.Stream;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Named;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.MethodSource;

import ch.admin.bar.siard2.api.MetaTable;
import ch.admin.bar.siard2.api.generated.ForeignKeyType;
import ch.admin.bar.siard2.api.generated.MatchTypeType;
import ch.admin.bar.siard2.api.generated.ReferenceType;
import ch.admin.bar.siard2.api.generated.ReferentialActionType;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;

public class MetaForeignKeyImplTest {

    private MetaForeignKeyImpl metaForeignKey; // class under test

    private final ForeignKeyType foreignKeyType = new ForeignKeyType();

    private final ArchiveImpl archive = mock(ArchiveImpl.class); // read-only by default
    private final MetaTable metaTable = mock(MetaTable.class, RETURNS_DEEP_STUBS);

    @BeforeEach
    void setup() {
        when(metaTable.getTable().getParentSchema().getParentArchive()).thenReturn(archive);
        when(metaTable.getParentMetaSchema().getName()).thenReturn("sales");
        // the real change tracking, so that tests can check its result
        when(archive.isMetaDataDifferent(any(), any())).thenCallRealMethod();
        when(archive.isMetaDataUnchanged()).thenCallRealMethod();
        metaForeignKey = new MetaForeignKeyImpl(metaTable, foreignKeyType);
    }

    // --- reading ---

    @Test
    void shouldGetParentMetaTable() {
        assertSame(metaTable, metaForeignKey.getParentMetaTable());
    }

    @Test
    void shouldReturnNull_optionalValuesNotSet() {
        assertNull(metaForeignKey.getReferencedSchema());
        assertNull(metaForeignKey.getReferencedTable());
        assertNull(metaForeignKey.getMatchType());
        assertNull(metaForeignKey.getDeleteAction());
        assertNull(metaForeignKey.getUpdateAction());
        assertNull(metaForeignKey.getDescription());
    }

    @Test
    void shouldGetSearchElements_inInterfaceOrder() throws IOException {
        // given
        fillForeignKey();

        // when
        String[] searchElements = metaForeignKey.getSearchElements(null);

        // then
        assertArrayEquals(new String[]{
                "fk_customer", "customer_id, country", "shop", "customers", "id, country_code",
                "FULL", "CASCADE", "SET NULL", "The customer"
        }, searchElements);
    }

    @Test
    void shouldUseNameAsLabel() {
        // given
        foreignKeyType.setName("fk\\u0020customer");

        // when // then
        assertEquals("fk customer", metaForeignKey.getName());
        assertEquals("fk customer", metaForeignKey.toString());
    }

    // --- references ---

    @Test
    void shouldGetColumns() {
        // given
        addReference("customer_id", "id");

        // when // then
        assertEquals(List.of("customer_id"), metaForeignKey.getColumns());
    }

    @Test
    void shouldGetReferencedColumns() {
        // given
        addReference("customer_id", "id");

        // when // then
        assertEquals(List.of("id"), metaForeignKey.getReferencedColumns());
    }

    @Test
    void shouldBeValid_onlyWithReferences() {
        assertFalse(metaForeignKey.isValid());

        addReference("customer_id", "id");

        assertTrue(metaForeignKey.isValid());
    }

    @Test
    void shouldJoinColumnsWithComma_noReferences() {
        assertEquals("", metaForeignKey.getColumnsString());
    }

    @Test
    void shouldJoinColumnsWithComma() {
        // given
        addReference("customer_id", "id");
        addReference("country", "country_code");

        // when // then
        assertEquals("customer_id, country", metaForeignKey.getColumnsString());
    }

    @Test
    void shouldJoinReferencesWithComma_noReferences() {
        assertEquals("", metaForeignKey.getReferencesString());
    }

    @Test
    void shouldJoinReferencesWithComma() {
        // given
        addReference("customer_id", "id");
        addReference("country", "country_code");

        // when // then
        assertEquals("id, country_code", metaForeignKey.getReferencesString());
    }

    @Test
    void shouldAddReference_marksMetadataAsModified() throws IOException {
        // given
        givenWritableArchive();

        // when
        metaForeignKey.addReference("customer_id", "id");

        // then
        assertEquals("customer_id", metaForeignKey.getColumnsString());
        assertEquals("id", metaForeignKey.getReferencesString());
        assertFalse(archive.isMetaDataUnchanged());
    }

    @Test
    void shouldAddReference_escapesText() throws IOException {
        // given
        givenWritableArchive();

        // when
        metaForeignKey.addReference("a\\b", "c\\d");

        // then
        ReferenceType reference = foreignKeyType.getReference().get(0);
        assertEquals("a\\u005Cb", reference.getColumn());
        assertEquals("c\\u005Cd", reference.getReferenced());
        assertEquals(List.of("a\\b"), metaForeignKey.getColumns());
        assertEquals(List.of("c\\d"), metaForeignKey.getReferencedColumns());
    }

    @Test
    void shouldAddReference_throwsForReadOnlyArchive() {
        // when
        IOException exception = assertThrows(IOException.class, () -> metaForeignKey.addReference("customer_id", "id"));

        // then
        assertEquals("Reference cannot be set! The archive is not open for changes to its primary data.", exception.getMessage());
        assertFalse(metaForeignKey.isValid());
        assertTrue(archive.isMetaDataUnchanged());
    }

    // --- rules shared by all setters that need a writable archive ---

    /** Every setter with the value that {@link #fillForeignKey()} stores. */
    static Stream<Named<Setter>> setters() {
        return Stream.of(
                named("setReferencedSchema", foreignKey -> foreignKey.setReferencedSchema("shop")),
                named("setReferencedTable", foreignKey -> foreignKey.setReferencedTable("customers")),
                named("setMatchType", foreignKey -> foreignKey.setMatchType("FULL")),
                named("setDeleteAction", foreignKey -> foreignKey.setDeleteAction("CASCADE")),
                named("setUpdateAction", foreignKey -> foreignKey.setUpdateAction("SET NULL")));
    }

    @ParameterizedTest
    @MethodSource("setters")
    void shouldSet_throwsForReadOnlyArchive(Setter setter) throws IOException {
        // given
        String[] before = metaForeignKey.getSearchElements(null);

        // when
        assertThrows(IOException.class, () -> setter.applyTo(metaForeignKey));

        // then
        assertArrayEquals(before, metaForeignKey.getSearchElements(null));
        assertTrue(archive.isMetaDataUnchanged());
    }

    @ParameterizedTest
    @MethodSource("setters")
    void shouldSet_marksMetadataAsModified(Setter setter) throws IOException {
        // given
        givenWritableArchive();

        // when
        setter.applyTo(metaForeignKey);

        // then
        assertFalse(archive.isMetaDataUnchanged());
    }

    @ParameterizedTest
    @MethodSource("setters")
    void shouldSet_sameValueDoesNotMarkMetadataAsModified(Setter setter) throws IOException {
        // given
        givenWritableArchive();
        fillForeignKey();

        // when
        setter.applyTo(metaForeignKey);

        // then
        assertTrue(archive.isMetaDataUnchanged());
    }

    // --- referenced schema and table ---

    @Test
    void shouldSetReferencedSchema_escapesText() throws IOException {
        // given
        givenWritableArchive();

        // when
        metaForeignKey.setReferencedSchema("a\\b");

        // then
        assertEquals("a\\u005Cb", foreignKeyType.getReferencedSchema());
        assertEquals("a\\b", metaForeignKey.getReferencedSchema());
    }

    @Test
    void shouldSetReferencedTable_escapesText() throws IOException {
        // given
        givenWritableArchive();

        // when
        metaForeignKey.setReferencedTable("a\\b");

        // then
        assertEquals("a\\u005Cb", foreignKeyType.getReferencedTable());
        assertEquals("a\\b", metaForeignKey.getReferencedTable());
    }

    @Test
    void shouldSetReferencedTable_usesSchemaOfParentTableAsDefault() throws IOException {
        // given
        givenWritableArchive();

        // when
        metaForeignKey.setReferencedTable("customers");

        // then
        assertEquals("sales", metaForeignKey.getReferencedSchema());
    }

    @Test
    void shouldSetReferencedTable_keepsExistingSchema() throws IOException {
        // given
        givenWritableArchive();
        foreignKeyType.setReferencedSchema("shop");

        // when
        metaForeignKey.setReferencedTable("customers");

        // then
        assertEquals("shop", metaForeignKey.getReferencedSchema());
    }

    // --- match type and referential actions ---

    @ParameterizedTest
    @CsvSource({"FULL,FULL", "PARTIAL,PARTIAL", "SIMPLE,SIMPLE", "' simple ',SIMPLE"})
    void shouldSetMatchType(String input, String expected) throws IOException {
        // given
        givenWritableArchive();

        // when
        metaForeignKey.setMatchType(input);

        // then
        assertEquals(expected, metaForeignKey.getMatchType());
    }

    @Test
    void shouldSetMatchType_throwsForInvalidValue() {
        // given
        givenWritableArchive();
        fillForeignKey();

        // when
        IllegalArgumentException exception = assertThrows(IllegalArgumentException.class, () -> metaForeignKey.setMatchType("GAGA"));

        // then
        assertTrue(exception.getMessage().startsWith("Invalid match type!"));
        assertEquals("FULL", metaForeignKey.getMatchType());
    }

    @Test
    void shouldSetMatchType_throwsForReadOnlyArchive() {
        // when
        IOException exception = assertThrows(IOException.class, () -> metaForeignKey.setMatchType("matchtype"));

        // then
        assertEquals("Match type cannot be set! The archive is not open for changes to its primary data.", exception.getMessage());
        assertNull(metaForeignKey.getMatchType());
    }

    @ParameterizedTest
    @CsvSource({"CASCADE,CASCADE", "SET NULL,SET NULL", "SET DEFAULT,SET DEFAULT", "RESTRICT,RESTRICT",
            "NO ACTION,NO ACTION", "' no action ',NO ACTION"})
    void shouldSetDeleteAndUpdateAction(String input, String expected) throws IOException {
        // given
        givenWritableArchive();

        // when // then
        metaForeignKey.setDeleteAction(input);
        assertEquals(expected, metaForeignKey.getDeleteAction());
        assertNull(metaForeignKey.getUpdateAction());

        metaForeignKey.setUpdateAction(input);
        assertEquals(expected, metaForeignKey.getUpdateAction());
    }

    @Test
    void shouldSetDeleteAction_throwsForInvalidValue() {
        // given
        givenWritableArchive();
        fillForeignKey();

        // when
        IllegalArgumentException exception = assertThrows(IllegalArgumentException.class, () -> metaForeignKey.setDeleteAction("GAGA"));

        // then
        assertTrue(exception.getMessage().startsWith("Invalid referential action!"));
        assertEquals("CASCADE", metaForeignKey.getDeleteAction());
    }

    @Test
    void shouldSetUpdateAction_throwsForInvalidValue() {
        // given
        givenWritableArchive();
        fillForeignKey();

        // when
        IllegalArgumentException exception = assertThrows(IllegalArgumentException.class, () -> metaForeignKey.setUpdateAction("GAGA"));

        // then
        assertTrue(exception.getMessage().startsWith("Invalid referential action!"));
        assertEquals("SET NULL", metaForeignKey.getUpdateAction());
    }

    // --- description ---

    @Test
    void shouldSetDescription_evenForReadOnlyArchive() {
        // when
        metaForeignKey.setDescription("a\\b");

        // then
        assertEquals("a\\u005Cb", foreignKeyType.getDescription());
        assertEquals("a\\b", metaForeignKey.getDescription());
        assertFalse(archive.isMetaDataUnchanged());
    }

    @Test
    void shouldSetDescription_sameValueDoesNotMarkMetadataAsModified() {
        // given
        fillForeignKey();

        // when
        metaForeignKey.setDescription("The customer");

        // then
        assertTrue(archive.isMetaDataUnchanged());
    }

    @Test
    void shouldSetTemplate_fillsMissingDescription() {
        // given
        ForeignKeyType template = new ForeignKeyType();
        template.setDescription("From\\u005Ctemplate");

        // when
        metaForeignKey.setTemplate(template);

        // then
        assertEquals("From\\template", metaForeignKey.getDescription());
    }

    @Test
    void shouldSetTemplate_keepsExistingDescription() {
        // given
        fillForeignKey();
        ForeignKeyType template = new ForeignKeyType();
        template.setDescription("From template");

        // when
        metaForeignKey.setTemplate(template);

        // then
        assertEquals("The customer", metaForeignKey.getDescription());
    }

    // --- helpers ---

    @FunctionalInterface
    interface Setter {
        void applyTo(MetaForeignKeyImpl foreignKey) throws IOException;
    }

    private void givenWritableArchive() {
        when(archive.canModifyPrimaryData()).thenReturn(true);
    }

    /** Fills the JAXB object directly, so that the archive is not marked as modified. */
    private void fillForeignKey() {
        foreignKeyType.setName("fk_customer");
        foreignKeyType.setReferencedSchema("shop");
        foreignKeyType.setReferencedTable("customers");
        addReference("customer_id", "id");
        addReference("country", "country_code");
        foreignKeyType.setMatchType(MatchTypeType.FULL);
        foreignKeyType.setDeleteAction(ReferentialActionType.CASCADE);
        foreignKeyType.setUpdateAction(ReferentialActionType.SET_NULL);
        foreignKeyType.setDescription("The customer");
    }

    private void addReference(String column, String referenced) {
        ReferenceType reference = new ReferenceType();
        reference.setColumn(column);
        reference.setReferenced(referenced);
        foreignKeyType.getReference().add(reference);
    }

}
