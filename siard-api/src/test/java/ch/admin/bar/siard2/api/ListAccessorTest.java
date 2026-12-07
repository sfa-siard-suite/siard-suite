package ch.admin.bar.siard2.api;

import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The list accessors must return the same elements in the same order as the count + index getters.
 */
class ListAccessorTest {

    private Archive archive;

    @BeforeEach
    void open() throws IOException {
        archive = ArchiveImpl.newInstance();
        archive.openReadOnly(new File("src/test/resources/testfiles/sfdboe.siard"));
    }

    @AfterEach
    void close() throws IOException {
        archive.close();
    }

    @FunctionalInterface
    interface Indexed<T> {
        T get(int index) throws IOException;
    }

    private static <T> void assertMatches(List<T> list, int count, Indexed<T> indexed) throws IOException {
        assertEquals(count, list.size());
        for (int i = 0; i < count; i++) {
            Object expected = indexed.get(i);
            if (expected instanceof String) {
                assertEquals(expected, list.get(i));
            } else {
                assertSame(expected, list.get(i));
            }
        }
        assertThrows(UnsupportedOperationException.class, () -> list.add(null));
    }

    private List<MetaSchema> metaSchemas() {
        return archive.getMetaData().getMetaSchemaList();
    }

    private List<MetaTable> metaTables() {
        return metaSchemas().stream().flatMap(s -> s.getMetaTableList().stream()).toList();
    }

    private List<MetaColumn> metaColumns() {
        return metaTables().stream().flatMap(t -> t.getMetaColumnList().stream()).toList();
    }

    @Test
    void archive() throws IOException {
        assertTrue(archive.getSchemas() > 0);
        assertMatches(archive.getSchemaList(), archive.getSchemas(), archive::getSchema);
    }

    @Test
    void schema() throws IOException {
        for (Schema schema : archive.getSchemaList()) {
            assertMatches(schema.getTableList(), schema.getTables(), schema::getTable);
        }
    }

    @Test
    void metaData() throws IOException {
        MetaData md = archive.getMetaData();
        assertMatches(md.getMetaSchemaList(), md.getMetaSchemas(), md::getMetaSchema);
        assertMatches(md.getMetaUserList(), md.getMetaUsers(), md::getMetaUser);
        assertMatches(md.getMetaRoleList(), md.getMetaRoles(), md::getMetaRole);
        assertMatches(md.getMetaPrivilegeList(), md.getMetaPrivileges(), md::getMetaPrivilege);
        assertTrue(md.getMetaRoles() > 0 && md.getMetaPrivileges() > 0);
    }

    @Test
    void metaSchema() throws IOException {
        for (MetaSchema ms : metaSchemas()) {
            assertMatches(ms.getMetaTableList(), ms.getMetaTables(), ms::getMetaTable);
            assertMatches(ms.getMetaViewList(), ms.getMetaViews(), ms::getMetaView);
            assertMatches(ms.getMetaRoutineList(), ms.getMetaRoutines(), ms::getMetaRoutine);
            assertMatches(ms.getMetaTypeList(), ms.getMetaTypes(), ms::getMetaType);
        }
    }

    @Test
    void metaTable() throws IOException {
        for (MetaTable mt : metaTables()) {
            assertMatches(mt.getMetaColumnList(), mt.getMetaColumns(), mt::getMetaColumn);
            assertMatches(mt.getMetaForeignKeyList(), mt.getMetaForeignKeys(), mt::getMetaForeignKey);
            assertMatches(mt.getMetaCandidateKeyList(), mt.getMetaCandidateKeys(), mt::getMetaCandidateKey);
            assertMatches(mt.getMetaCheckConstraintList(), mt.getMetaCheckConstraints(), mt::getMetaCheckConstraint);
            assertMatches(mt.getMetaTriggerList(), mt.getMetaTriggers(), mt::getMetaTrigger);
        }
    }

    @Test
    void metaView() throws IOException {
        for (MetaSchema ms : metaSchemas()) {
            for (MetaView mv : ms.getMetaViewList()) {
                assertMatches(mv.getMetaColumnList(), mv.getMetaColumns(), mv::getMetaColumn);
            }
        }
    }

    @Test
    void metaRoutine() throws IOException {
        for (MetaSchema ms : metaSchemas()) {
            for (MetaRoutine mr : ms.getMetaRoutineList()) {
                assertMatches(mr.getMetaParameterList(), mr.getMetaParameters(), mr::getMetaParameter);
            }
        }
    }

    @Test
    void metaType() throws IOException {
        for (MetaSchema ms : metaSchemas()) {
            for (MetaType mt : ms.getMetaTypeList()) {
                assertMatches(mt.getMetaAttributeList(), mt.getMetaAttributes(), mt::getMetaAttribute);
            }
        }
    }

    @Test
    void metaForeignKey() throws IOException {
        List<MetaForeignKey> keys = metaTables().stream().flatMap(t -> t.getMetaForeignKeyList().stream()).toList();
        assertTrue(!keys.isEmpty());
        for (MetaForeignKey fk : keys) {
            assertMatches(fk.getColumnList(), fk.getReferences(), fk::getColumn);
            assertMatches(fk.getReferencedList(), fk.getReferences(), fk::getReferenced);
        }
    }

    @Test
    void metaUniqueKey() throws IOException {
        List<MetaUniqueKey> keys = new ArrayList<>();
        for (MetaTable mt : metaTables()) {
            keys.addAll(mt.getMetaCandidateKeyList());
            if (mt.getMetaPrimaryKey() != null) {
                keys.add(mt.getMetaPrimaryKey());
            }
        }
        assertTrue(!keys.isEmpty());
        for (MetaUniqueKey uk : keys) {
            assertMatches(uk.getColumnList(), uk.getColumns(), uk::getColumn);
        }
    }

    @Test
    void metaValue() throws IOException {
        for (MetaColumn mc : metaColumns()) {
            assertMatches(mc.getMetaFieldList(), mc.getMetaFields(), mc::getMetaField);
        }
    }

    @Test
    void emptyCollectionGivesEmptyList() {
        assertTrue(Stream.of(metaTables().get(0).getMetaTriggerList(), metaTables().get(0).getMetaCheckConstraintList())
                         .allMatch(List::isEmpty));
    }
}
