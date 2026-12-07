package ch.admin.bar.siardsuite.model.database;

import ch.admin.bar.siard2.api.Schema;
import lombok.Getter;
import lombok.Setter;
import lombok.val;

import java.util.List;
import java.util.stream.Collectors;

@Getter
@Setter
public class DatabaseSchema {

    private final Schema schema;

    private final List<DatabaseTable> tables;
    private final List<DatabaseView> views;
    private final List<DatabaseType> types;
    private final List<Routine> routines;

    @Setter
    @Getter
    private String description;

    protected DatabaseSchema(Schema schema) {
        this.schema = schema;
        val metaSchema = schema.getMetaSchema();

        this.description = metaSchema.getDescription();

        this.tables = schema.getTableList()
                                   .stream()
                                   .map(DatabaseTable::new)
                                   .collect(Collectors.toList());

        this.views = metaSchema.getMetaViewList()
                                  .stream()
                                  .map(DatabaseView::new)
                                  .collect(Collectors.toList());

        this.routines = metaSchema.getMetaRoutineList()
                                     .stream()
                                     .map(Routine::new)
                                     .collect(Collectors.toList());

        this.types = metaSchema.getMetaTypeList()
                                  .stream()
                                  .map(DatabaseType::new)
                                  .collect(Collectors.toList());
    }

    public void write() {
        schema.getMetaSchema()
              .setDescription(description);
    }

    public String getName() {
        return schema.getMetaSchema()
                     .getName();
    }
}
