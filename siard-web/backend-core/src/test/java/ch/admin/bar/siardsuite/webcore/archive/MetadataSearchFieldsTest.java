package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ArchiveDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.AttributeDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ColumnDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ParameterDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.RoutineDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SchemaDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchKind;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.TableDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.TypeDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ViewDto;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * The search tests exactly the fields the pages show (design D2 of the change add-metadata-search): the pages render
 * the browse API's response of each object, so the searched fields per kind are that response's fields without the
 * exceptions below. A field added to a response fails this test until it is searched or listed as an exception.
 */
class MetadataSearchFieldsTest {

    /** Response fields that are not searched: indexes, counts, lists and app state; Yes/No fields (design D2). */
    private static final Set<String> NOT_SEARCHED = Set.of(
            "index", "columns", "attributes", "parameters", "tables", "views", "types", "routines",
            "userCount", "roleCount", "privilegeCount", "schemas", "formatEditable", "fileWritable", "revision",
            "fileName", "lob", "nullable", "instantiable", "isFinal");

    @Test
    void searchedFieldsAreTheFieldsOfEachResponse() throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        archive.openReadOnly(TestArchives.fixture("sample.siard").toFile());
        Map<SearchKind, Set<SearchField>> searched;
        try {
            searched = MetadataSearch.fieldsByKind(archive);
        } finally {
            archive.close();
        }

        Map<SearchKind, Class<? extends Record>> responses = new EnumMap<>(SearchKind.class);
        responses.put(SearchKind.database, ArchiveDto.class);
        responses.put(SearchKind.schema, SchemaDto.class);
        responses.put(SearchKind.table, TableDto.class);
        responses.put(SearchKind.view, ViewDto.class);
        responses.put(SearchKind.column, ColumnDto.class);
        responses.put(SearchKind.type, TypeDto.class);
        responses.put(SearchKind.attribute, AttributeDto.class);
        responses.put(SearchKind.routine, RoutineDto.class);
        responses.put(SearchKind.parameter, ParameterDto.class);

        assertEquals(responses.keySet(), searched.keySet(), "sample.siard must have every kind of object");
        responses.forEach((kind, response) -> assertEquals(shown(response), names(searched.get(kind)),
                kind.name()));
    }

    private static Set<String> shown(Class<? extends Record> response) {
        return Arrays.stream(response.getRecordComponents())
                .map(component -> component.getName())
                .filter(name -> !NOT_SEARCHED.contains(name))
                .collect(Collectors.toCollection(TreeSet::new));
    }

    private static Set<String> names(Set<SearchField> fields) {
        return fields.stream().map(Enum::name).collect(Collectors.toCollection(TreeSet::new));
    }
}
