package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ChangeDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.MetadataHitDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.MetadataSearchDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchKind;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.List;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * Spec archive-metadata-search, requirements "Searched values", "Case-insensitive matching", "Draft values are
 * searched" and "Hits in tree order" on the parsed metadata (design D2–D6 of the change add-metadata-search).
 */
class MetadataSearchTest {

    /** The pages a hit may open: the database and the object pages, never a group, Records or access list page. */
    private static final Pattern OBJECT_PAGE = Pattern.compile(
            "|/schemas/\\d+(/(tables|views|types|routines)/\\d+(/(columns|attributes|parameters)/\\d+)?)?");

    private Archive archive;
    private String tsimple;

    @BeforeEach
    void open() throws IOException {
        archive = ArchiveImpl.newInstance();
        archive.openReadOnly(TestArchives.fixture("sample.siard").toFile());
        tsimple = TestArchives.tablePath("sample.siard", "TSIMPLE");
    }

    @AfterEach
    void close() throws IOException {
        archive.close();
    }

    @Test
    void findsTableByItsName() throws IOException {
        MetadataHitDto hit = hit(search("tsimple"), tsimple);

        assertEquals(SearchKind.table, hit.kind());
        assertEquals("TSIMPLE", hit.name());
        assertEquals(List.of("SampleSchema"), hit.parents());
        assertTrue(hit.fields().contains(SearchField.name));
    }

    @Test
    void schemaValueIsFoundOnceOnObjectPagesOnly() throws IOException {
        List<MetadataHitDto> hits = search("SampleSchema");

        List<MetadataHitDto> schemas = hits.stream().filter(hit -> hit.kind() == SearchKind.schema).toList();
        assertEquals(1, schemas.size());
        assertEquals("SampleSchema", schemas.getFirst().name());
        assertTrue(schemas.getFirst().fields().contains(SearchField.name));
        assertTrue(hits.stream().allMatch(hit -> OBJECT_PAGE.matcher(hit.path()).matches()), hits::toString);
    }

    @Test
    void booleansAreSearchedAsStoredLikeAnyOtherText() throws IOException {
        // a part of the value matches, as for any other field
        assertEquals(search("true"), search("TRU"));
        List<MetadataHitDto> hits = search("true");

        // the same 40 pages as the desktop's search for "true" on sample.siard: every nullable column and attribute,
        // and the three types, which are instantiable and final
        assertEquals(40, hits.size(), hits::toString);
        List<MetadataHitDto> types = hits.stream().filter(hit -> hit.kind() == SearchKind.type).toList();
        assertEquals(3, types.size());
        assertTrue(types.stream().allMatch(hit ->
                hit.fields().equals(List.of(SearchField.instantiable, SearchField.isFinal))), types::toString);
        assertTrue(hits.stream().filter(hit -> hit.kind() == SearchKind.column || hit.kind() == SearchKind.attribute)
                .allMatch(hit -> hit.fields().equals(List.of(SearchField.nullable))), hits::toString);
    }

    @Test
    void noMatch() throws IOException {
        assertEquals(List.of(), search("zz-no-such-value-zz"));
    }

    @Test
    void nonAsciiLettersMatchRegardlessOfCase() throws IOException {
        List<MetadataHitDto> hits = search("änderung", new ChangeDto(tsimple, "description", "ÄNDERUNG 2024"));

        assertTrue(hit(hits, tsimple).fields().contains(SearchField.description));
    }

    @Test
    void specialCharactersAreLiteral() throws IOException {
        assertEquals(List.of(), search("T.IMPLE"));

        List<MetadataHitDto> hits = search(".*", new ChangeDto(tsimple, "description", "x.*y"));

        assertEquals(List.of(tsimple), hits.stream().map(MetadataHitDto::path).toList());
    }

    @Test
    void draftedValueReplacesTheSavedOne() throws IOException {
        assertTrue(search("draftonly").isEmpty());

        List<MetadataHitDto> hits = search("draftonly", new ChangeDto(tsimple, "description", "a draftonly text"));

        assertEquals(List.of(SearchField.description), hit(hits, tsimple).fields());
    }

    @Test
    void draftedValueNoLongerMatches() throws IOException {
        String saved = archive.getMetaData().getDbName();
        assertTrue(hit(search(saved), "").fields().contains(SearchField.dbName));

        List<MetadataHitDto> hits = search(saved, new ChangeDto("", "dbName", "renamed"));

        assertTrue(hits.stream().noneMatch(hit -> hit.path().isEmpty() && hit.fields().contains(SearchField.dbName)));
    }

    @Test
    void invalidChangeIsRejected() {
        for (ChangeDto change : List.of(new ChangeDto("/schemas/99", "description", "x"),
                new ChangeDto(tsimple, "name", "x"), new ChangeDto(tsimple, "description", null))) {
            ProblemException e = assertThrows(ProblemException.class, () -> search("x", change));
            assertEquals(400, e.status());
        }
    }

    @Test
    void hitsFollowTheTree() throws IOException {
        List<String> paths = search("e").stream().map(MetadataHitDto::path).toList();

        assertTrue(paths.size() > 2, paths::toString);
        assertEquals("", paths.getFirst());
        int table = paths.indexOf(tsimple);
        assertTrue(table >= 0, paths::toString);
        // a table's columns follow it directly
        paths.stream().filter(path -> path.startsWith(tsimple + "/columns/"))
                .forEach(column -> assertTrue(paths.indexOf(column) > table));
        assertEquals(paths, search("e").stream().map(MetadataHitDto::path).toList());
    }

    @Test
    void pageSlicesOneBatchFromTheOffset() {
        List<MetadataHitDto> hits = List.of(hitAt("a"), hitAt("b"), hitAt("c"), hitAt("d"), hitAt("e"));

        MetadataSearchDto first = MetadataSearch.page(hits, 0, 2);
        MetadataSearchDto last = MetadataSearch.page(hits, 4, 2);
        MetadataSearchDto beyond = MetadataSearch.page(hits, 100000, 2);

        assertEquals(List.of("a", "b"), first.hits().stream().map(MetadataHitDto::path).toList());
        assertEquals(List.of("e"), last.hits().stream().map(MetadataHitDto::path).toList());
        assertEquals(List.of(), beyond.hits());
        assertEquals(5, first.total());
        assertEquals(5, beyond.total());
        assertEquals(100000, beyond.offset());
    }

    private List<MetadataHitDto> search(String q, ChangeDto... changes) throws IOException {
        return MetadataSearch.search(archive, q, List.of(changes));
    }

    private static MetadataHitDto hit(List<MetadataHitDto> hits, String path) {
        return hits.stream().filter(hit -> hit.path().equals(path)).findFirst()
                .orElseThrow(() -> new AssertionError("no hit at " + path + " in " + hits));
    }

    private static MetadataHitDto hitAt(String path) {
        return new MetadataHitDto(path, SearchKind.table, path, List.of(), List.of(SearchField.name));
    }
}
