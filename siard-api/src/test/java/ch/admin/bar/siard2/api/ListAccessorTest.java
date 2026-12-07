package ch.admin.bar.siard2.api;

import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.File;
import java.io.IOException;
import java.util.List;
import java.util.function.Function;
import java.util.function.ToIntFunction;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The list accessors return the archive's collections in metadata.xml order, read-only.
 * Expected counts are the element counts in the metadata.xml of sfdboe.siard.
 */
class ListAccessorTest {

    private Archive archive;
    private MetaData md;

    @BeforeEach
    void open() throws IOException {
        archive = ArchiveImpl.newInstance();
        archive.openReadOnly(new File("src/test/resources/testfiles/sfdboe.siard"));
        md = archive.getMetaData();
    }

    @AfterEach
    void close() throws IOException {
        archive.close();
    }

    private List<MetaTable> metaTables() {
        return md.getMetaSchemas().stream().flatMap(ms -> ms.getMetaTables().stream()).toList();
    }

    private static <T> int total(List<T> parents, ToIntFunction<T> size) {
        return parents.stream().mapToInt(size).sum();
    }

    private static void assertReadOnly(List<?> list) {
        assertThrows(UnsupportedOperationException.class, () -> list.add(null));
        assertThrows(IndexOutOfBoundsException.class, () -> list.get(list.size()));
        assertThrows(IndexOutOfBoundsException.class, () -> list.get(-1));
    }

    /** Each element is the one the lookup by name returns, so content comes from the archive. */
    private static <T> void assertByName(List<T> list, Function<T, String> name, Function<String, T> lookup) {
        list.forEach(element -> assertSame(element, lookup.apply(name.apply(element))));
    }

    @Test
    void archiveAndSchemas() {
        List<Schema> schemas = archive.getSchemas();
        assertFalse(schemas.isEmpty());
        assertEquals(md.getMetaSchemas().size(), schemas.size());
        assertByName(schemas, s -> s.getMetaSchema().getName(), archive::getSchema);
        assertReadOnly(schemas);
        for (Schema schema : schemas) {
            assertEquals(schema.getMetaSchema().getMetaTables().size(), schema.getTables().size());
            assertByName(schema.getTables(), t -> t.getMetaTable().getName(), schema::getTable);
        }
    }

    @Test
    void metaData() {
        assertEquals(2, md.getMetaUsers().size());
        assertEquals(2, md.getMetaRoles().size());
        assertEquals(25, md.getMetaPrivileges().size());
        assertByName(md.getMetaSchemas(), MetaSchema::getName, md::getMetaSchema);
        assertByName(md.getMetaUsers(), MetaUser::getName, md::getMetaUser);
        assertByName(md.getMetaRoles(), MetaRole::getName, md::getMetaRole);
        assertReadOnly(md.getMetaPrivileges());
    }

    @Test
    void metaSchema() {
        List<MetaSchema> schemas = md.getMetaSchemas();
        assertEquals(13, total(schemas, ms -> ms.getMetaViews().size()));
        assertEquals(12, total(schemas, ms -> ms.getMetaRoutines().size()));
        for (MetaSchema ms : schemas) {
            assertByName(ms.getMetaTables(), MetaTable::getName, ms::getMetaTable);
            assertByName(ms.getMetaViews(), MetaView::getName, ms::getMetaView);
            assertByName(ms.getMetaTypes(), MetaType::getName, ms::getMetaType);
            assertByName(ms.getMetaRoutines(), MetaRoutine::getSpecificName, ms::getMetaRoutine);
            assertReadOnly(ms.getMetaTables());
        }
    }

    @Test
    void metaTable() {
        List<MetaTable> tables = metaTables();
        assertEquals(18, total(tables, mt -> mt.getMetaForeignKeys().size()));
        assertEquals(3, total(tables, mt -> mt.getMetaCandidateKeys().size()));
        assertTrue(tables.stream().allMatch(mt -> mt.getMetaTriggers().isEmpty()));
        assertTrue(tables.stream().allMatch(mt -> mt.getMetaCheckConstraints().isEmpty()));
        for (MetaTable mt : tables) {
            assertByName(mt.getMetaColumns(), MetaColumn::getName, mt::getMetaColumn);
            assertByName(mt.getMetaForeignKeys(), MetaForeignKey::getName, mt::getMetaForeignKey);
            assertByName(mt.getMetaCandidateKeys(), MetaUniqueKey::getName, mt::getMetaCandidateKey);
            assertReadOnly(mt.getMetaColumns());
        }
    }

    @Test
    void metaView() {
        for (MetaSchema ms : md.getMetaSchemas()) {
            for (MetaView mv : ms.getMetaViews()) {
                assertFalse(mv.getMetaColumns().isEmpty());
                assertByName(mv.getMetaColumns(), MetaColumn::getName, mv::getMetaColumn);
            }
        }
    }

    @Test
    void metaRoutineAndType() {
        List<MetaSchema> schemas = md.getMetaSchemas();
        List<MetaRoutine> routines = schemas.stream().flatMap(ms -> ms.getMetaRoutines().stream()).toList();
        List<MetaType> types = schemas.stream().flatMap(ms -> ms.getMetaTypes().stream()).toList();
        assertEquals(2, total(routines, mr -> mr.getMetaParameters().size()));
        assertEquals(53, total(types, mt -> mt.getMetaAttributes().size()));
        routines.forEach(mr -> assertByName(mr.getMetaParameters(), MetaParameter::getName, mr::getMetaParameter));
        types.forEach(mt -> assertByName(mt.getMetaAttributes(), MetaAttribute::getName, mt::getMetaAttribute));
    }

    @Test
    void keys() {
        for (MetaTable mt : metaTables()) {
            for (MetaForeignKey fk : mt.getMetaForeignKeys()) {
                assertFalse(fk.getColumns().isEmpty());
                assertEquals(fk.getColumns().size(), fk.getReferencedColumns().size());
                fk.getColumns().forEach(column -> assertNotNull(mt.getMetaColumn(column)));
                assertReadOnly(fk.getColumns());
            }
            for (MetaUniqueKey uk : mt.getMetaCandidateKeys()) {
                assertFalse(uk.getColumns().isEmpty());
                uk.getColumns().forEach(column -> assertNotNull(mt.getMetaColumn(column)));
            }
        }
    }

    @Test
    void metaValueFields() throws IOException {
        for (MetaTable mt : metaTables()) {
            for (MetaColumn mc : mt.getMetaColumns()) {
                for (MetaField field : mc.getMetaFields()) {
                    assertSame(field, mc.getMetaField(field.getName()));
                }
            }
        }
    }
}
