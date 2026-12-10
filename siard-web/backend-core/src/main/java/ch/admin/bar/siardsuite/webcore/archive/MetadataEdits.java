package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaColumn;
import ch.admin.bar.siard2.api.MetaData;
import ch.admin.bar.siard2.api.MetaRoutine;
import ch.admin.bar.siard2.api.MetaSchema;
import ch.admin.bar.siard2.api.MetaTable;
import ch.admin.bar.siard2.api.MetaType;
import ch.admin.bar.siard2.api.MetaView;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ChangeDto;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The editable metadata fields per object (design D3, spec "Editable metadata fields"): the fields the
 * desktop app edits and can save. An object is named by the archive API's index path; columns, attributes and
 * parameters, which have no path of their own in the browse API, extend their parent's path the same
 * way ({@code /schemas/0/tables/0/columns/2}).
 */
final class MetadataEdits {

    /**
     * Database fields that must not be empty: the root elements of type {@code mandatoryString} in the SIARD
     * metadata schema ({@code res/metadata.xsd} in siard-api; {@code dbname} there). The schema accepts
     * whitespace, but a blank value is rejected too, as the desktop app does. MetadataEditsTest compares this
     * set with the schema.
     */
    static final Set<String> MANDATORY = Set.of("dbName", "dataOwner", "dataOriginTimespan");

    private static final Pattern PATH = Pattern.compile(
            "/schemas/(\\d+)(?:/(tables|views|types|routines)/(\\d+)(?:/(columns|attributes|parameters)/(\\d+))?)?");

    @FunctionalInterface
    interface Setter {
        void set(String value) throws IOException;
    }

    private MetadataEdits() {
    }

    /**
     * Checks every change against {@code archive}: an unknown object, a field that is not editable, a missing
     * value or an empty mandatory field answers 422.
     */
    static void validate(Archive archive, List<ChangeDto> changes) {
        for (ChangeDto change : changes) {
            setter(archive, change);
            if (change.value() == null) {
                throw invalid("The value of " + change.field() + " is missing");
            }
            if (MANDATORY.contains(change.field()) && change.value().isBlank()) {
                throw invalid(change.field() + " must not be empty");
            }
        }
    }

    /** Applies validated changes to an archive opened for writing. */
    static void apply(Archive archive, List<ChangeDto> changes) throws IOException {
        for (ChangeDto change : changes) {
            setter(archive, change).set(change.value());
        }
    }

    private static Setter setter(Archive archive, ChangeDto change) {
        Map<String, Setter> fields = fields(archive, change.path() == null ? "" : change.path());
        if (fields == null) {
            throw invalid("Unknown object " + change.path());
        }
        Setter setter = fields.get(change.field());
        if (setter == null) {
            throw invalid("The field " + change.field() + " cannot be edited");
        }
        return setter;
    }

    /** The editable fields of the object at {@code path}, or null if there is no such object. */
    static Map<String, Setter> fields(Archive archive, String path) {
        if (path.isEmpty()) {
            return database(archive.getMetaData());
        }
        Matcher m = PATH.matcher(path);
        if (!m.matches()) {
            return null;
        }
        MetaSchema ms = element(archive.getMetaData().getMetaSchemas(), m.group(1));
        if (ms == null) {
            return null;
        }
        if (m.group(2) == null) {
            return Map.of("description", ms::setDescription);
        }
        String child = m.group(4);
        return switch (m.group(2)) {
            case "tables" -> {
                MetaTable mt = element(ms.getMetaTables(), m.group(3));
                if (mt == null) yield null;
                yield child == null ? Map.of("description", mt::setDescription)
                        : column(element(mt.getMetaColumns(), m.group(5)), child);
            }
            case "views" -> {
                MetaView mv = element(ms.getMetaViews(), m.group(3));
                if (mv == null) yield null;
                yield child == null
                        ? Map.of("description", mv::setDescription, "query", mv::setQuery)
                        : column(element(mv.getMetaColumns(), m.group(5)), child);
            }
            case "types" -> {
                MetaType mt = element(ms.getMetaTypes(), m.group(3));
                if (mt == null) yield null;
                if (child == null) yield Map.of("description", mt::setDescription);
                var ma = "attributes".equals(child) ? element(mt.getMetaAttributes(), m.group(5)) : null;
                yield ma == null ? null : Map.of("description", ma::setDescription);
            }
            case "routines" -> {
                MetaRoutine mr = element(ms.getMetaRoutines(), m.group(3));
                if (mr == null) yield null;
                if (child == null) {
                    yield Map.of("description", mr::setDescription, "body", mr::setBody);
                }
                var mp = "parameters".equals(child) ? element(mr.getMetaParameters(), m.group(5)) : null;
                yield mp == null ? null : Map.of("description", mp::setDescription);
            }
            default -> null;
        };
    }

    private static Map<String, Setter> database(MetaData md) {
        Map<String, Setter> fields = new LinkedHashMap<>();
        fields.put("dbName", md::setDbName);
        fields.put("description", md::setDescription);
        fields.put("dataOwner", md::setDataOwner);
        fields.put("dataOriginTimespan", md::setDataOriginTimespan);
        fields.put("archiver", md::setArchiver);
        fields.put("archiverContact", md::setArchiverContact);
        return fields;
    }

    private static Map<String, Setter> column(MetaColumn mc, String child) {
        if (mc == null || !"columns".equals(child)) {
            return null;
        }
        return Map.of("description", mc::setDescription, "mimeType", mc::setMimeType);
    }

    /** The element at the decimal {@code index}, or null if it is out of range. */
    private static <T> T element(List<T> list, String index) {
        try {
            int i = Integer.parseInt(index);
            return i < list.size() ? list.get(i) : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static ProblemException invalid(String detail) {
        return new ProblemException(422, detail);
    }
}
