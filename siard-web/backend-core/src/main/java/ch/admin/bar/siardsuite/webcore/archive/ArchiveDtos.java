package ch.admin.bar.siardsuite.webcore.archive;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSubTypes;
import com.fasterxml.jackson.annotation.JsonTypeInfo;
import org.eclipse.microprofile.openapi.annotations.media.DiscriminatorMapping;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

import java.time.LocalDate;
import java.util.List;

/**
 * The response bodies of the archive API: records mapped from siard-api, which itself is never
 * serialised (design D6).
 */
public final class ArchiveDtos {

    private ArchiveDtos() {
    }

    public record SchemaRef(int index, String name) {
    }

    /**
     * {@code formatEditable} is false for a SIARD 1.0 archive, whose format the app does not edit;
     * {@code fileWritable} tells whether the archive file may be written (if not, Save as still works); {@code revision} is an opaque value that changes whenever the file changes (design D4, D7); and {@code fileName}
     * is the file's name without its folder.
     */
    public record ArchiveDto(String dbName, String description, String dataOwner, String dataOriginTimespan,
                             String archiver, String archiverContact, LocalDate archivalDate, String version,
                             String databaseProduct, String connection, String databaseUser, String lobFolder,
                             int userCount, int roleCount, int privilegeCount, List<SchemaRef> schemas,
                             @Schema(required = true) boolean formatEditable,
                             @Schema(required = true) boolean fileWritable,
                             @Schema(required = true) String revision,
                             @Schema(required = true, description = "The archive file's name, without its folder")
                             String fileName) {
    }

    /**
     * One changed field: {@code path} names the object by the archive API's path, empty for the database
     * (design D3); {@code value} is the field's new text.
     */
    public record ChangeDto(String path, String field, String value) {
    }

    /** A save request: the {@code revision} the changes were made on, and the changes. */
    public record SaveMetadataRequest(String revision, List<ChangeDto> changes) {
    }

    /**
     * A metadata search (spec archive-metadata-search): the term {@code q}, the browser's unsaved {@code changes},
     * whose values are searched in place of the saved ones, and the {@code offset} of the first hit to answer.
     */
    public record MetadataSearchRequest(String q, List<ChangeDto> changes, Long offset) {
    }

    /** The kind of object whose page a search hit opens. The constants are the wire values. */
    public enum SearchKind {
        database, schema, table, view, column, type, attribute, routine, parameter
    }

    /**
     * A field a search can match: the browse API's property name of a field shown on an object's page; {@code name}
     * also stands for a name shown only in the page heading. The constants are the wire values.
     */
    public enum SearchField {
        name, version, dbName, databaseProduct, connection, databaseUser, description, dataOwner,
        dataOriginTimespan, archivalDate, archiver, archiverContact, lobFolder, rows, queryOriginal, query,
        position, mode, mimeType, type, typeSchema, typeName, typeOriginal, defaultValue, cardinality, category,
        base, specificName, source, body, characteristics, returnType, nullable, instantiable,
        /** A type's final; {@code final} is a Java keyword. */
        @JsonProperty("final") isFinal
    }

    /**
     * One page with a match: its archive API {@code path} ({@code ""} for the database), its {@code kind} and
     * {@code name}, the names of the enclosing schema and table, view, type or routine, and the matched fields in
     * the page's order.
     */
    public record MetadataHitDto(@Schema(required = true) String path,
                                 @Schema(required = true) SearchKind kind,
                                 @Schema(required = true) String name,
                                 @Schema(required = true) List<String> parents,
                                 @Schema(required = true) List<SearchField> fields) {
    }

    /** {@code total} pages with a match, and at most one batch of hits from {@code offset}, in tree order. */
    public record MetadataSearchDto(@Schema(required = true) long total,
                                    @Schema(required = true) long offset,
                                    @Schema(required = true) List<MetadataHitDto> hits) {
    }

    /** The archive file's revision after a successful save. */
    public record SavedDto(@Schema(required = true) String revision) {
    }

    public record UserDto(String name, String description) {
    }

    public record RoleDto(String name, String admin, String description) {
    }

    public record PrivilegeDto(String type, String object, String grantor, String grantee, String option,
                               String description) {
    }

    public record TableRef(int index, String name, long rows, int columnCount) {
    }

    /** {@code rows} is the number of records the archive states for the view, {@code null} when it states none. */
    public record ViewRef(int index, String name, int columnCount, Long rows) {
    }

    /** A user-defined type as listed in its schema; {@code final} is a Java keyword, hence the rename. */
    public record TypeRef(int index, String name, String category, boolean instantiable,
                          @JsonProperty("final") boolean isFinal, String base, String description,
                          int attributeCount) {
    }

    public record RoutineRef(int index, String name, String specificName, String characteristics,
                             String returnType, int parameterCount) {
    }

    /** The lists are always sent, empty when the schema has none. */
    public record SchemaDto(int index, String name, String description,
                            @Schema(required = true) List<TableRef> tables,
                            @Schema(required = true) List<ViewRef> views,
                            @Schema(required = true) List<TypeRef> types,
                            @Schema(required = true) List<RoutineRef> routines) {
    }

    /** An attribute of a user-defined type; {@code cardinality} is null when it is not an array. */
    public record AttributeDto(String name, int position, String type, String typeSchema, String typeName,
                               String typeOriginal, boolean nullable, String defaultValue, Integer cardinality,
                               String description) {
    }

    /** {@code attributes} is always sent, empty when the type has none. */
    public record TypeDto(int index, String name, String category, boolean instantiable,
                          @JsonProperty("final") boolean isFinal, String base, String description,
                          @Schema(required = true) List<AttributeDto> attributes) {
    }

    /** A parameter of a routine; {@code cardinality} is null when it is not an array. */
    public record ParameterDto(String name, int position, String mode, String type, String typeSchema,
                               String typeName, String typeOriginal, Integer cardinality, String description) {
    }

    /** {@code parameters} is always sent, empty when the routine has none. */
    public record RoutineDto(int index, String name, String specificName, String characteristics, String returnType,
                             String source, String body, String description,
                             @Schema(required = true) List<ParameterDto> parameters) {
    }

    /**
     * A column of a table or view with the desktop column form's fields, in the table's or view's order:
     * {@code position} is 1-based; {@code lobFolder} is the folder as the archive stores it, never resolved;
     * {@code lob} marks a large-object type; missing values are {@code null}.
     */
    public record ColumnDto(int position, String name, String type, String typeSchema, String typeName,
                            String typeOriginal, boolean nullable, String defaultValue, Integer cardinality,
                            String lobFolder, String mimeType, String description, boolean lob) {
    }

    public record TableDto(int index, String name, String description, long rows,
                           @Schema(required = true) List<ColumnDto> columns) {
    }

    /** {@code rows} is {@code null} when the archive states no number of records for the view. */
    public record ViewDto(int index, String name, String description, String query, String queryOriginal, Long rows,
                          @Schema(required = true) List<ColumnDto> columns) {
    }

    /** A cell: SQL NULL, text or a large object (design D6). */
    @JsonTypeInfo(use = JsonTypeInfo.Id.NAME, property = "type")
    @JsonSubTypes({
            @JsonSubTypes.Type(value = NullCell.class, name = "null"),
            @JsonSubTypes.Type(value = TextCell.class, name = "text"),
            @JsonSubTypes.Type(value = LobCell.class, name = "lob")})
    @Schema(oneOf = {NullCell.class, TextCell.class, LobCell.class}, discriminatorProperty = "type",
            discriminatorMapping = {
                    @DiscriminatorMapping(value = "null", schema = NullCell.class),
                    @DiscriminatorMapping(value = "text", schema = TextCell.class),
                    @DiscriminatorMapping(value = "lob", schema = LobCell.class)})
    public sealed interface CellDto permits NullCell, TextCell, LobCell {
    }

    public record NullCell() implements CellDto {
    }

    public record TextCell(String value, boolean truncated) implements CellDto {
    }

    public record LobCell(long length) implements CellDto {
    }

    public record RowDto(long row, List<CellDto> cells) {
    }

    public record RowsDto(long total, long offset, List<RowDto> rows) {
    }

    /**
     * Result of one bounded search request (design D5): the match with every matching column of its
     * row (improve-table-search D1), or {@code complete} when the table end or the end row was
     * reached, or {@code nextRow} where to continue when the budget ran out.
     */
    public record SearchDto(boolean found, Long row, @Schema(required = true) List<Integer> columns,
                            boolean complete, Long nextRow) {

        static SearchDto noMatch() {
            return new SearchDto(false, null, List.of(), true, null);
        }
    }
}
