package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaData;
import ch.admin.bar.siard2.api.MetaRoutine;
import ch.admin.bar.siard2.api.MetaSchema;
import ch.admin.bar.siard2.api.MetaType;
import ch.admin.bar.siard2.api.MetaView;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ChangeDto;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.Function;
import java.util.stream.IntStream;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Design D3 of the change edit-archive-metadata: the table of editable fields per object and the change
 * validation (spec "Editable metadata fields", "Save writes the changes into the archive file").
 */
class MetadataEditsTest {

    /** One editable field: where it is and how siard-api reads it back. */
    private record Field(String path, String field, Function<Archive, String> read) {
    }

    @TempDir
    Path folder;

    private Path file;
    private int view;
    private int type;
    private int routine;

    @BeforeEach
    void copySample() throws IOException {
        file = TestArchives.copy("sample.siard", folder);
        Archive archive = open(true);
        try {
            MetaSchema ms = archive.getMetaData().getMetaSchemas().get(0);
            view = first(ms.getMetaViews().size(), i -> !ms.getMetaViews().get(i).getMetaColumns().isEmpty());
            type = first(ms.getMetaTypes().size(), i -> !ms.getMetaTypes().get(i).getMetaAttributes().isEmpty());
            routine = first(ms.getMetaRoutines().size(), i -> !ms.getMetaRoutines().get(i).getMetaParameters().isEmpty());
        } finally {
            archive.close();
        }
    }

    @Test
    void everyEditableFieldIsWritten() throws IOException {
        List<Field> fields = fields();
        List<ChangeDto> changes = new ArrayList<>();
        for (Field f : fields) {
            changes.add(new ChangeDto(f.path(), f.field(), "new " + f.path() + " " + f.field()));
        }

        Archive archive = open(false);
        MetadataEdits.validate(archive, changes);
        MetadataEdits.apply(archive, changes);
        archive.close();

        Archive reopened = open(true);
        try {
            for (Field f : fields) {
                assertEquals("new " + f.path() + " " + f.field(), f.read().apply(reopened), f.path() + " " + f.field());
            }
        } finally {
            reopened.close();
        }
    }

    @Test
    void theTableListsExactlyTheEditableFields() throws IOException {
        Archive archive = open(true);
        try {
            for (Field f : fields()) {
                Set<String> expected = new TreeSet<>();
                fields().stream().filter(g -> g.path().equals(f.path())).forEach(g -> expected.add(g.field()));
                Map<String, MetadataEdits.Setter> actual = MetadataEdits.fields(archive, f.path());
                assertEquals(expected, new TreeSet<>(actual.keySet()), f.path());
            }
        } finally {
            archive.close();
        }
    }

    @Test
    void readOnlyFieldIsRejected() throws IOException {
        assertInvalid(new ChangeDto("", "archivalDate", "2020-01-01"));
        assertInvalid(new ChangeDto("/schemas/0/tables/0", "rows", "7"));
        assertInvalid(new ChangeDto("/schemas/0/tables/0/columns/0", "name", "X"));
        // siard-api refuses both in an existing archive
        assertInvalid(new ChangeDto("/schemas/0/views/" + view, "queryOriginal", "x"));
        assertInvalid(new ChangeDto("/schemas/0/routines/" + routine, "source", "x"));
    }

    @Test
    void unknownObjectIsRejected() throws IOException {
        for (String path : List.of("/schemas/9", "/schemas/0/tables/99", "/schemas/0/tables/0/columns/99",
                "/schemas/0/tables/0/attributes/0", "/schemas/0/indexes/0", "/schemas/-1", "schemas/0",
                "/schemas/99999999999")) {
            assertInvalid(new ChangeDto(path, "description", "x"));
        }
    }

    @Test
    void blankMandatoryFieldIsRejected() throws IOException {
        for (String field : MetadataEdits.MANDATORY) {
            assertInvalid(new ChangeDto("", field, " "));
            assertInvalid(new ChangeDto("", field, ""));
        }
    }

    /** The mandatory fields are those the SIARD metadata schema marks so, with the API's name {@code dbName}. */
    @Test
    void mandatoryFieldsMatchTheSiardSchema() throws Exception {
        Set<String> mandatory = new TreeSet<>();
        try (InputStream xsd = Archive.class.getResourceAsStream(Archive.sSIARD2_META_DATA_XSD_RESOURCE)) {
            DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
            factory.setNamespaceAware(true);
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            NodeList elements = factory.newDocumentBuilder().parse(xsd)
                    .getElementsByTagNameNS(XMLConstants.W3C_XML_SCHEMA_NS_URI, "element");
            for (int i = 0; i < elements.getLength(); i++) {
                Element element = (Element) elements.item(i);
                if ("mandatoryString".equals(element.getAttribute("type"))) {
                    mandatory.add(element.getAttribute("name").equals("dbname") ? "dbName" : element.getAttribute("name"));
                }
            }
        }
        assertEquals(mandatory, new TreeSet<>(MetadataEdits.MANDATORY));
    }

    @Test
    void missingValueIsRejected() throws IOException {
        assertInvalid(new ChangeDto("", "description", null));
    }

    @Test
    void optionalFieldMayBeEmpty() throws IOException {
        Archive archive = open(true);
        try {
            MetadataEdits.validate(archive, List.of(new ChangeDto("", "description", ""),
                    new ChangeDto(null, "archiver", "")));
        } finally {
            archive.close();
        }
    }

    private void assertInvalid(ChangeDto change) throws IOException {
        Archive archive = open(true);
        try {
            ProblemException problem = assertThrows(ProblemException.class,
                    () -> MetadataEdits.validate(archive, List.of(change)), change.toString());
            assertEquals(422, problem.status(), change.toString());
        } finally {
            archive.close();
        }
    }

    private List<Field> fields() {
        String schema = "/schemas/0";
        String table = schema + "/tables/0";
        String column = table + "/columns/0";
        String viewPath = schema + "/views/" + view;
        String typePath = schema + "/types/" + type;
        String routinePath = schema + "/routines/" + routine;
        return List.of(
                new Field("", "dbName", a -> md(a).getDbName()),
                new Field("", "description", a -> md(a).getDescription()),
                new Field("", "dataOwner", a -> md(a).getDataOwner()),
                new Field("", "dataOriginTimespan", a -> md(a).getDataOriginTimespan()),
                new Field("", "archiver", a -> md(a).getArchiver()),
                new Field("", "archiverContact", a -> md(a).getArchiverContact()),
                new Field(schema, "description", a -> ms(a).getDescription()),
                new Field(table, "description", a -> ms(a).getMetaTables().get(0).getDescription()),
                new Field(column, "description",
                        a -> ms(a).getMetaTables().get(0).getMetaColumns().get(0).getDescription()),
                new Field(column, "mimeType", a -> ms(a).getMetaTables().get(0).getMetaColumns().get(0).getMimeType()),
                new Field(viewPath, "description", a -> view(a).getDescription()),
                new Field(viewPath, "query", a -> view(a).getQuery()),
                new Field(viewPath + "/columns/0", "description", a -> view(a).getMetaColumns().get(0).getDescription()),
                new Field(viewPath + "/columns/0", "mimeType", a -> view(a).getMetaColumns().get(0).getMimeType()),
                new Field(typePath, "description", a -> type(a).getDescription()),
                new Field(typePath + "/attributes/0", "description",
                        a -> type(a).getMetaAttributes().get(0).getDescription()),
                new Field(routinePath, "description", a -> routine(a).getDescription()),
                new Field(routinePath, "body", a -> routine(a).getBody()),
                new Field(routinePath + "/parameters/0", "description",
                        a -> routine(a).getMetaParameters().get(0).getDescription()));
    }

    private static MetaData md(Archive archive) {
        return archive.getMetaData();
    }

    private static MetaSchema ms(Archive archive) {
        return archive.getMetaData().getMetaSchemas().get(0);
    }

    private MetaView view(Archive archive) {
        return ms(archive).getMetaViews().get(view);
    }

    private MetaType type(Archive archive) {
        return ms(archive).getMetaTypes().get(type);
    }

    private MetaRoutine routine(Archive archive) {
        return ms(archive).getMetaRoutines().get(routine);
    }

    private Archive open(boolean readOnly) throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        if (readOnly) {
            archive.openReadOnly(file.toFile());
        } else {
            archive.open(file.toFile());
        }
        return archive;
    }

    private static int first(int size, java.util.function.IntPredicate test) {
        return IntStream.range(0, size).filter(test).findFirst()
                .orElseThrow(() -> new IllegalStateException("sample.siard lacks an object this test needs"));
    }
}
