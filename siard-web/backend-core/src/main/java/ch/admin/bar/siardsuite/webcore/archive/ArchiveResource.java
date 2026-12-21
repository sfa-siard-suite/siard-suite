package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.Cell;
import ch.admin.bar.siard2.api.MetaColumn;
import ch.admin.bar.siard2.api.MetaData;
import ch.admin.bar.siard2.api.MetaRoutine;
import ch.admin.bar.siard2.api.MetaSchema;
import ch.admin.bar.siard2.api.MetaTable;
import ch.admin.bar.siard2.api.MetaType;
import ch.admin.bar.siard2.api.MetaView;
import ch.admin.bar.siard2.api.Schema;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.TableRecord;
import ch.admin.bar.siard2.api.facade.TableRecordFacade;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ArchiveDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.AttributeDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.CellDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ParameterDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.PrivilegeDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.RoleDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.RoutineDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.RoutineRef;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ColumnDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.RowDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.RowsDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SchemaDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SchemaRef;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.SearchDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.TableDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.TableRef;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.TypeDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.TypeRef;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.UserDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ViewDto;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveDtos.ViewRef;
import ch.admin.bar.siardsuite.webcore.error.ProblemException;
import jakarta.inject.Inject;
import jakarta.ws.rs.DELETE;
import jakarta.ws.rs.GET;
import jakarta.ws.rs.Path;
import jakarta.ws.rs.PathParam;
import jakarta.ws.rs.Produces;
import jakarta.ws.rs.QueryParam;
import jakarta.ws.rs.container.ContainerRequestContext;
import jakarta.ws.rs.core.Context;
import jakarta.ws.rs.core.MediaType;
import jakarta.ws.rs.core.Response;
import jakarta.ws.rs.core.StreamingOutput;
import org.eclipse.microprofile.config.inject.ConfigProperty;
import org.eclipse.microprofile.openapi.annotations.enums.SchemaType;
import org.eclipse.microprofile.openapi.annotations.parameters.Parameter;
import org.jboss.resteasy.reactive.server.spi.ServerRequestContext;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.Reader;
import java.io.Writer;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.IntStream;

import static ch.admin.bar.siardsuite.webcore.archive.MetadataValues.cardinality;
import static ch.admin.bar.siardsuite.webcore.archive.MetadataValues.toLocalDate;

/**
 * The read-only archive API (spec archive-browsing) and explicit close (spec archive-registry).
 * Schemas, tables, views and columns are addressed by zero-based index (design D8); every request
 * holds the archive's lock while it reads (design D3).
 */
@Path("/api/archives/{archiveId}")
@Produces(MediaType.APPLICATION_JSON)
public class ArchiveResource {

    static final int DEFAULT_LIMIT = 100;
    static final int MAX_LIMIT = 1000;

    @Inject
    ArchiveRegistry registry;

    @Context
    ContainerRequestContext request;

    @Context
    ServerRequestContext requestContext;

    @ConfigProperty(name = "siard.archives.search.max-rows", defaultValue = "20000")
    long searchMaxRows;

    @ConfigProperty(name = "siard.archives.search.max-time", defaultValue = "PT5S")
    Duration searchMaxTime;

    @PathParam("archiveId")
    String archiveId;

    @GET
    public ArchiveDto archive() {
        try (ArchiveLease lease = acquire()) {
            Archive archive = lease.archive();
            MetaData md = archive.getMetaData();
            List<Schema> schemaList = archive.getSchemas();
            List<SchemaRef> schemas = IntStream.range(0, schemaList.size())
                    .mapToObj(i -> new SchemaRef(i, schemaList.get(i).getMetaSchema().getName()))
                    .toList();
            return new ArchiveDto(md.getDbName(), md.getDescription(), md.getDataOwner(), md.getDataOriginTimespan(),
                    md.getArchiver(), md.getArchiverContact(), toLocalDate(md.getArchivalDate()), md.getVersion(),
                    md.getDatabaseProduct(), md.getConnection(), md.getDatabaseUser(),
                    md.getLobFolder() == null ? null : md.getLobFolder().toString(),
                    md.getMetaUsers().size(), md.getMetaRoles().size(), md.getMetaPrivileges().size(),
                    schemas, ArchiveRegistry.formatEditable(archive), Files.isWritable(lease.file()), lease.revision(),
                    lease.file().getFileName().toString());
        }
    }

    @GET
    @Path("/users")
    public List<UserDto> users() {
        try (ArchiveLease lease = acquire()) {
            MetaData md = lease.archive().getMetaData();
            return md.getMetaUsers().stream()
                    .map(user -> new UserDto(user.getName(), user.getDescription()))
                    .toList();
        }
    }

    @GET
    @Path("/roles")
    public List<RoleDto> roles() {
        try (ArchiveLease lease = acquire()) {
            MetaData md = lease.archive().getMetaData();
            return md.getMetaRoles().stream()
                    .map(role -> new RoleDto(role.getName(), role.getAdmin(), role.getDescription()))
                    .toList();
        }
    }

    @GET
    @Path("/privileges")
    public List<PrivilegeDto> privileges() {
        try (ArchiveLease lease = acquire()) {
            MetaData md = lease.archive().getMetaData();
            return md.getMetaPrivileges().stream()
                    .map(privilege -> new PrivilegeDto(privilege.getType(), privilege.getObject(),
                            privilege.getGrantor(), privilege.getGrantee(), privilege.getOption(),
                            privilege.getDescription()))
                    .toList();
        }
    }

    @DELETE
    public void close() {
        registry.close(ArchiveScopeFilter.scopeOf(request), new ArchiveId(archiveId));
    }

    @GET
    @Path("/schemas/{s}")
    public SchemaDto schema(@PathParam("s") int s) {
        try (ArchiveLease lease = acquire()) {
            Schema schema = schema(lease, s);
            MetaSchema ms = schema.getMetaSchema();
            List<Table> tableList = schema.getTables();
            List<MetaView> viewList = ms.getMetaViews();
            List<MetaType> typeList = ms.getMetaTypes();
            List<MetaRoutine> routineList = ms.getMetaRoutines();
            List<TableRef> tables = IntStream.range(0, tableList.size())
                    .mapToObj(t -> {
                        MetaTable mt = tableList.get(t).getMetaTable();
                        return new TableRef(t, mt.getName(), mt.getRows(), mt.getMetaColumns().size());
                    })
                    .toList();
            List<ViewRef> views = IntStream.range(0, viewList.size())
                    .mapToObj(v -> {
                        MetaView mv = viewList.get(v);
                        return new ViewRef(v, mv.getName(), mv.getMetaColumns().size(), MetadataValues.rows(mv));
                    })
                    .toList();
            List<TypeRef> types = IntStream.range(0, typeList.size())
                    .mapToObj(t -> {
                        MetaType mt = typeList.get(t);
                        return new TypeRef(t, mt.getName(), mt.getCategory(), mt.isInstantiable(), mt.isFinal(),
                                mt.getBase(), mt.getDescription(), mt.getMetaAttributes().size());
                    })
                    .toList();
            List<RoutineRef> routines = IntStream.range(0, routineList.size())
                    .mapToObj(r -> {
                        MetaRoutine mr = routineList.get(r);
                        return new RoutineRef(r, mr.getName(), mr.getSpecificName(), mr.getCharacteristic(),
                                mr.getReturnType(), mr.getMetaParameters().size());
                    })
                    .toList();
            return new SchemaDto(s, ms.getName(), ms.getDescription(), tables, views, types, routines);
        }
    }

    @GET
    @Path("/schemas/{s}/types/{t}")
    public TypeDto type(@PathParam("s") int s, @PathParam("t") int t) {
        try (ArchiveLease lease = acquire()) {
            MetaSchema ms = schema(lease, s).getMetaSchema();
            MetaType mt = element(ms.getMetaTypes(), t);
            List<AttributeDto> attributes = mt.getMetaAttributes().stream()
                    .map(ma -> new AttributeDto(ma.getName(), ma.getPosition(), ma.getType(), ma.getTypeSchema(),
                            ma.getTypeName(), ma.getTypeOriginal(), ma.isNullable(), ma.getDefaultValue(),
                            cardinality(ma.getCardinality()), ma.getDescription()))
                    .toList();
            return new TypeDto(t, mt.getName(), mt.getCategory(), mt.isInstantiable(), mt.isFinal(), mt.getBase(),
                    mt.getDescription(), attributes);
        }
    }

    @GET
    @Path("/schemas/{s}/routines/{r}")
    public RoutineDto routine(@PathParam("s") int s, @PathParam("r") int r) {
        try (ArchiveLease lease = acquire()) {
            MetaSchema ms = schema(lease, s).getMetaSchema();
            MetaRoutine mr = element(ms.getMetaRoutines(), r);
            List<ParameterDto> parameters = mr.getMetaParameters().stream()
                    .map(mp -> new ParameterDto(mp.getName(), mp.getPosition(), mp.getMode(), mp.getType(),
                            mp.getTypeSchema(), mp.getTypeName(), mp.getTypeOriginal(),
                            cardinality(mp.getCardinality()), mp.getDescription()))
                    .toList();
            return new RoutineDto(r, mr.getName(), mr.getSpecificName(), mr.getCharacteristic(), mr.getReturnType(),
                    mr.getSource(), mr.getBody(), mr.getDescription(), parameters);
        }
    }

    @GET
    @Path("/schemas/{s}/tables/{t}")
    public TableDto table(@PathParam("s") int s, @PathParam("t") int t) throws IOException {
        try (ArchiveLease lease = acquire()) {
            MetaTable mt = table(schema(lease, s), t).getMetaTable();
            List<MetaColumn> columnList = mt.getMetaColumns();
            List<ColumnDto> columns = new ArrayList<>();
            for (MetaColumn mc : columnList) {
                columns.add(column(mc));
            }
            return new TableDto(t, mt.getName(), mt.getDescription(), mt.getRows(), columns);
        }
    }

    @GET
    @Path("/schemas/{s}/views/{v}")
    public ViewDto view(@PathParam("s") int s, @PathParam("v") int v) throws IOException {
        try (ArchiveLease lease = acquire()) {
            MetaSchema ms = schema(lease, s).getMetaSchema();
            MetaView mv = element(ms.getMetaViews(), v);
            List<ColumnDto> columns = new ArrayList<>();
            for (MetaColumn mc : mv.getMetaColumns()) {
                columns.add(column(mc));
            }
            return new ViewDto(v, mv.getName(), mv.getDescription(), mv.getQuery(), mv.getQueryOriginal(),
                    MetadataValues.rows(mv), columns);
        }
    }

    @GET
    @Path("/schemas/{s}/tables/{t}/rows")
    public RowsDto rows(@PathParam("s") int s, @PathParam("t") int t,
                        // numbers parsed here, so a malformed value answers 400 with problem details (D11)
                        @QueryParam("offset") @Parameter(schema = @org.eclipse.microprofile.openapi.annotations.media.Schema(type = SchemaType.INTEGER, format = "int64")) String offsetParam,
                        @QueryParam("limit") @Parameter(schema = @org.eclipse.microprofile.openapi.annotations.media.Schema(type = SchemaType.INTEGER, format = "int64")) String limitParam)
            throws IOException {
        long offset = parse(offsetParam, 0, "offset");
        long limit = parse(limitParam, DEFAULT_LIMIT, "limit");
        if (offset < 0) {
            throw new ProblemException(400, "offset must not be negative");
        }
        if (limit < 1 || limit > MAX_LIMIT) {
            throw new ProblemException(400, "limit must be between 1 and " + MAX_LIMIT);
        }
        try (ArchiveLease lease = acquire()) {
            Table table = table(schema(lease, s), t);
            List<TableRecord> records = lease.cursors().page(table, offset, (int) limit);
            List<RowDto> rows = new ArrayList<>(records.size());
            for (int i = 0; i < records.size(); i++) {
                TableRecord record = records.get(i);
                List<CellDto> cells = new ArrayList<>();
                for (Cell cell : new TableRecordFacade(record).getCells()) {
                    cells.add(CellRenderer.render(cell));
                }
                rows.add(new RowDto(offset + i, cells));
            }
            return new RowsDto(table.getMetaTable().getRows(), offset, rows);
        }
    }

    static final int MAX_QUERY = 200;

    /**
     * Finds the next row after {@code afterRow} and before {@code untilRow} with a cell whose displayed
     * text contains {@code q}, within the search budget; the lock is released between requests (design D5).
     */
    @GET
    @Path("/schemas/{s}/tables/{t}/search")
    public SearchDto search(@PathParam("s") int s, @PathParam("t") int t, @QueryParam("q") String q,
                            @QueryParam("matchCase") @Parameter(schema = @org.eclipse.microprofile.openapi.annotations.media.Schema(type = SchemaType.BOOLEAN)) String matchCaseParam,
                            @QueryParam("afterRow") @Parameter(schema = @org.eclipse.microprofile.openapi.annotations.media.Schema(type = SchemaType.INTEGER, format = "int64")) String afterRowParam,
                            @QueryParam("untilRow") @Parameter(schema = @org.eclipse.microprofile.openapi.annotations.media.Schema(type = SchemaType.INTEGER, format = "int64")) String untilRowParam) throws IOException {
        if (q == null || q.isEmpty() || q.length() > MAX_QUERY) {
            throw new ProblemException(400, "q must have 1 to " + MAX_QUERY + " characters");
        }
        boolean matchCase = Boolean.parseBoolean(matchCaseParam);
        long afterRow = parse(afterRowParam, -1, "afterRow");
        if (afterRow < -1) {
            throw new ProblemException(400, "afterRow must be -1 or more");
        }
        long untilRow = parse(untilRowParam, Long.MAX_VALUE, "untilRow");
        if (untilRow < 0) {
            throw new ProblemException(400, "untilRow must be 0 or more");
        }
        try (ArchiveLease lease = acquire()) {
            Table table = table(schema(lease, s), t);
            return SearchScan.run(lease.cursors(), table, afterRow + 1, untilRow, q, matchCase,
                                  searchMaxRows, searchMaxTime);
        }
    }

    /**
     * Streams a cell's full content as an attachment (design D7). The archive's lock is held until
     * the last byte is written, and released when the request completes, whether the body was
     * written, failed, aborted or never written at all ({@code HEAD}, client gone before writing).
     */
    @GET
    @Path("/schemas/{s}/tables/{t}/rows/{row}/columns/{c}/content")
    @Produces(MediaType.APPLICATION_OCTET_STREAM)
    public Response content(@PathParam("s") int s, @PathParam("t") int t, @PathParam("row") long row,
                            @PathParam("c") int c) throws IOException {
        ArchiveLease lease = acquire();
        requestContext.registerCompletionCallback(failure -> lease.close());
        Table table = table(schema(lease, s), t);
        if (row < 0 || row >= table.getMetaTable().getRows()) {
            throw ArchiveRegistry.notFound();
        }
        TableRecord record = lease.cursors().page(table, row, 1).getFirst();
        List<Cell> cells = new TableRecordFacade(record).getCells();
        if (c < 0 || c >= cells.size()) {
            throw ArchiveRegistry.notFound();
        }
        Cell cell = cells.get(c);
        if (cell.isNull()) {
            throw ArchiveRegistry.notFound();
        }
        StreamingOutput body = output -> write(cell, output);
        return Response.ok(body, MediaType.APPLICATION_OCTET_STREAM_TYPE)
                .header("Content-Disposition", "attachment; filename=\"t" + t + "-r" + row + "-c" + c + ".bin\"")
                .header("X-Content-Type-Options", "nosniff")
                .build();
    }

    /** Binary content as stored, text as UTF-8, the encoding siard-api stores text LOBs in (S3). */
    private static void write(Cell cell, OutputStream output) throws IOException {
        if (CellRenderer.isBinary(cell)) {
            try (InputStream input = cell.getInputStream()) {
                input.transferTo(output);
            }
            return;
        }
        Writer writer = new OutputStreamWriter(output, StandardCharsets.UTF_8);
        if (CellRenderer.isReaderType(cell)) {
            try (Reader reader = cell.getReader()) {
                reader.transferTo(writer);
            }
        } else {
            writer.write(CellRenderer.text(cell, Integer.MAX_VALUE));
        }
        writer.flush();
    }

    private ArchiveLease acquire() {
        return registry.acquire(ArchiveScopeFilter.scopeOf(request), new ArchiveId(archiveId));
    }

    private static Schema schema(ArchiveLease lease, int s) {
        return element(lease.archive().getSchemas(), s);
    }

    private static Table table(Schema schema, int t) {
        return element(schema.getTables(), t);
    }

    /** The element at {@code index}, or 404 if the index is out of range. */
    private static <T> T element(List<T> list, int index) {
        if (index < 0 || index >= list.size()) {
            throw ArchiveRegistry.notFound();
        }
        return list.get(index);
    }

    private static ColumnDto column(MetaColumn mc) throws IOException {
        URI lobFolder = mc.getLobFolder();
        return new ColumnDto(mc.getPosition(), mc.getName(), mc.getType(), mc.getTypeSchema(),
                mc.getTypeName(), mc.getTypeOriginal(), mc.isNullable(), mc.getDefaultValue(),
                cardinality(mc.getCardinality()), lobFolder == null ? null : lobFolder.toString(), mc.getMimeType(),
                mc.getDescription(), CellRenderer.isBinaryType(mc.getPreType()));
    }

    private static long parse(String value, long defaultValue, String name) {
        if (value == null || value.isEmpty()) {
            return defaultValue;
        }
        try {
            return Long.parseLong(value);
        } catch (NumberFormatException e) {
            throw new ProblemException(400, name + " must be a whole number");
        }
    }
}
