package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaAttribute;
import ch.admin.bar.siard2.api.MetaColumn;
import ch.admin.bar.siard2.api.MetaData;
import ch.admin.bar.siard2.api.MetaParameter;
import ch.admin.bar.siard2.api.MetaRoutine;
import ch.admin.bar.siard2.api.MetaSchema;
import ch.admin.bar.siard2.api.MetaTable;
import ch.admin.bar.siard2.api.MetaType;
import ch.admin.bar.siard2.api.MetaView;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ChangeDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.MetadataHitDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.MetadataSearchDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchKind;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;

import java.io.IOException;
import java.net.URI;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.archivalDate;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.instantiable;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.isFinal;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.nullable;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.archiver;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.archiverContact;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.base;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.body;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.cardinality;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.category;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.characteristics;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.connection;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.dataOriginTimespan;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.dataOwner;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.databaseProduct;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.databaseUser;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.dbName;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.defaultValue;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.description;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.lobFolder;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.mimeType;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.mode;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.name;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.position;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.query;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.queryOriginal;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.returnType;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.rows;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.source;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.specificName;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.type;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.typeName;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.typeOriginal;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.typeSchema;
import static ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchField.version;

/**
 * Searches an archive's metadata for a term (spec archive-metadata-search; design D1–D6 of the change
 * add-metadata-search). It walks the parsed metadata in the order of the fully expanded structure tree and tests
 * the fields each object's page shows, each value only on its owner's page. It reads no record and no ZIP entry.
 */
final class MetadataSearch {

    /** The number of hits in one answer: the dialog's "Show more" batch. */
    static final int BATCH = 100;

    /** Receives each object page of the walk with its fields in page order and their saved values. */
    @FunctionalInterface
    private interface PageVisitor {
        void visit(String path, SearchKind kind, String objectName, List<String> parents,
                   Map<SearchField, Object> values);
    }

    private final PageVisitor visitor;

    private MetadataSearch(PageVisitor visitor) {
        this.visitor = visitor;
    }

    /**
     * All hits for {@code q} in tree order, with the values of {@code changes} in place of the saved ones. A change
     * that names no object, a field that is not editable or a missing value answers 400.
     */
    static List<MetadataHitDto> search(Archive archive, String q, List<ChangeDto> changes) throws IOException {
        Pattern pattern = Pattern.compile(Pattern.quote(q), Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);
        Map<String, String> drafted = drafted(archive, changes);
        List<MetadataHitDto> hits = new ArrayList<>();
        new MetadataSearch((path, kind, objectName, parents, values) -> {
            List<SearchField> matched = new ArrayList<>();
            values.forEach((field, saved) -> {
                String key = key(path, field.name());
                String value = drafted.containsKey(key) ? drafted.get(key) : text(saved);
                if (value != null && pattern.matcher(value).find()) {
                    matched.add(field);
                }
            });
            if (!matched.isEmpty()) {
                hits.add(new MetadataHitDto(path, kind, objectName == null ? "" : objectName, parents,
                        List.copyOf(matched)));
            }
        }).walk(archive.getMetaData());
        return hits;
    }

    /** The fields the search tests per kind, for the kinds the archive has (MetadataSearchFieldsTest). */
    static Map<SearchKind, Set<SearchField>> fieldsByKind(Archive archive) throws IOException {
        Map<SearchKind, Set<SearchField>> fields = new EnumMap<>(SearchKind.class);
        new MetadataSearch((path, kind, objectName, parents, values) ->
                fields.computeIfAbsent(kind, k -> new LinkedHashSet<>()).addAll(values.keySet()))
                .walk(archive.getMetaData());
        return fields;
    }

    /** The batch of {@code size} hits from {@code offset}. */
    static MetadataSearchDto page(List<MetadataHitDto> hits, long offset, int size) {
        int from = (int) Math.min(offset, hits.size());
        int to = Math.min(from + size, hits.size());
        return new MetadataSearchDto(hits.size(), offset, List.copyOf(hits.subList(from, to)));
    }

    private static Map<String, String> drafted(Archive archive, List<ChangeDto> changes) {
        Map<String, String> drafted = new HashMap<>();
        for (ChangeDto change : changes) {
            String path = change.path() == null ? "" : change.path();
            Map<String, MetadataEdits.Setter> fields = MetadataEdits.fields(archive, path);
            if (fields == null || !fields.containsKey(change.field()) || change.value() == null) {
                throw new ProblemException(400, "Invalid change of " + change.field() + " at " + path);
            }
            drafted.put(key(path, change.field()), change.value());
        }
        return drafted;
    }

    private void walk(MetaData md) throws IOException {
        Map<SearchField, Object> database = new LinkedHashMap<>();
        database.put(version, md.getVersion());
        database.put(dbName, md.getDbName());
        database.put(databaseProduct, md.getDatabaseProduct());
        database.put(connection, md.getConnection());
        database.put(databaseUser, md.getDatabaseUser());
        database.put(description, md.getDescription());
        database.put(dataOwner, md.getDataOwner());
        database.put(dataOriginTimespan, md.getDataOriginTimespan());
        database.put(archivalDate, date(md.getArchivalDate()));
        database.put(archiver, md.getArchiver());
        database.put(archiverContact, md.getArchiverContact());
        database.put(lobFolder, md.getLobFolder());
        test("", SearchKind.database, md.getDbName(), List.of(), database);

        List<MetaSchema> schemas = md.getMetaSchemas();
        for (int s = 0; s < schemas.size(); s++) {
            schema("/schemas/" + s, schemas.get(s));
        }
    }

    private void schema(String path, MetaSchema ms) throws IOException {
        String schemaName = ms.getName();
        test(path, SearchKind.schema, schemaName, List.of(), fields(name, schemaName, description, ms.getDescription()));
        List<String> inSchema = List.of(schemaName);

        List<MetaType> types = ms.getMetaTypes();
        for (int t = 0; t < types.size(); t++) {
            MetaType mt = types.get(t);
            String typePath = path + "/types/" + t;
            test(typePath, SearchKind.type, mt.getName(), inSchema, fields(name, mt.getName(),
                    category, mt.getCategory(), instantiable, mt.isInstantiable(), isFinal, mt.isFinal(),
                    base, mt.getBase(), description, mt.getDescription()));
            List<MetaAttribute> attributes = mt.getMetaAttributes();
            for (int a = 0; a < attributes.size(); a++) {
                MetaAttribute ma = attributes.get(a);
                test(typePath + "/attributes/" + a, SearchKind.attribute, ma.getName(),
                        List.of(schemaName, mt.getName()), fields(name, ma.getName(), position, ma.getPosition(),
                                type, ma.getType(), typeSchema, ma.getTypeSchema(), typeName, ma.getTypeName(),
                                typeOriginal, ma.getTypeOriginal(), nullable, ma.isNullable(),
                                defaultValue, ma.getDefaultValue(),
                                cardinality, cardinality(ma.getCardinality()), description, ma.getDescription()));
            }
        }

        List<MetaTable> tables = ms.getMetaTables();
        for (int t = 0; t < tables.size(); t++) {
            MetaTable mt = tables.get(t);
            String tablePath = path + "/tables/" + t;
            test(tablePath, SearchKind.table, mt.getName(), inSchema,
                    fields(name, mt.getName(), rows, mt.getRows(), description, mt.getDescription()));
            columns(tablePath, List.of(schemaName, mt.getName()), mt.getMetaColumns());
        }

        List<MetaRoutine> routines = ms.getMetaRoutines();
        for (int r = 0; r < routines.size(); r++) {
            MetaRoutine mr = routines.get(r);
            String routinePath = path + "/routines/" + r;
            test(routinePath, SearchKind.routine, mr.getName(), inSchema, fields(name, mr.getName(),
                    specificName, mr.getSpecificName(), source, mr.getSource(), body, mr.getBody(),
                    characteristics, mr.getCharacteristic(), returnType, mr.getReturnType(),
                    description, mr.getDescription()));
            List<MetaParameter> parameters = mr.getMetaParameters();
            for (int p = 0; p < parameters.size(); p++) {
                MetaParameter mp = parameters.get(p);
                test(routinePath + "/parameters/" + p, SearchKind.parameter, mp.getName(),
                        List.of(schemaName, mr.getName()), fields(name, mp.getName(), position, mp.getPosition(),
                                mode, mp.getMode(), type, mp.getType(), typeSchema, mp.getTypeSchema(),
                                typeName, mp.getTypeName(), typeOriginal, mp.getTypeOriginal(),
                                cardinality, cardinality(mp.getCardinality()), description, mp.getDescription()));
            }
        }

        List<MetaView> views = ms.getMetaViews();
        for (int v = 0; v < views.size(); v++) {
            MetaView mv = views.get(v);
            String viewPath = path + "/views/" + v;
            test(viewPath, SearchKind.view, mv.getName(), inSchema, fields(name, mv.getName(),
                    queryOriginal, mv.getQueryOriginal(), query, mv.getQuery(),
                    rows, mv.getRows() < 0 ? null : mv.getRows(), description, mv.getDescription()));
            columns(viewPath, List.of(schemaName, mv.getName()), mv.getMetaColumns());
        }
    }

    private void columns(String parentPath, List<String> parents, List<MetaColumn> columns) throws IOException {
        for (int c = 0; c < columns.size(); c++) {
            MetaColumn mc = columns.get(c);
            test(parentPath + "/columns/" + c, SearchKind.column, mc.getName(), parents, fields(name, mc.getName(),
                    position, mc.getPosition(), lobFolder, mc.getLobFolder(), mimeType, mc.getMimeType(),
                    type, mc.getType(), typeSchema, mc.getTypeSchema(), typeName, mc.getTypeName(),
                    typeOriginal, mc.getTypeOriginal(), nullable, mc.isNullable(), defaultValue, mc.getDefaultValue(),
                    cardinality, cardinality(mc.getCardinality()), description, mc.getDescription()));
        }
    }

    /** Hands the page at {@code path} to the visitor: the search adds a hit when one of its values matches. */
    private void test(String path, SearchKind kind, String objectName, List<String> parents,
                      Map<SearchField, Object> values) {
        visitor.visit(path, kind, objectName, parents, values);
    }

    /** A page's fields in its order, as alternating field and value; a missing value is null. */
    private static Map<SearchField, Object> fields(Object... fieldsAndValues) {
        Map<SearchField, Object> fields = new LinkedHashMap<>();
        for (int i = 0; i < fieldsAndValues.length; i += 2) {
            fields.put((SearchField) fieldsAndValues[i], fieldsAndValues[i + 1]);
        }
        return fields;
    }

    /** A value as the page shows it: text, numbers and booleans ({@code true}/{@code false}) as they are, a folder as stored, a date as ISO date. */
    private static String text(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof URI uri) {
            return uri.toString();
        }
        return String.valueOf(value);
    }

    /** siard-api reports a missing cardinality (not an array) as -1. */
    private static Integer cardinality(int cardinality) {
        return cardinality < 0 ? null : cardinality;
    }

    private static LocalDate date(Calendar calendar) {
        return calendar == null ? null : LocalDate.ofInstant(calendar.toInstant(), calendar.getTimeZone().toZoneId());
    }

    private static String key(String path, String field) {
        return path + "#" + field;
    }
}
