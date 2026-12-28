package ch.admin.bar.siard2.cmd;

import ch.admin.bar.siard2.api.MetaColumn;
import ch.admin.bar.siard2.api.MetaType;
import ch.admin.bar.siard2.api.generated.CategoryType;
import ch.enterag.utils.database.SqlTypes;

import java.io.IOException;
import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Types;


// understands how to read the value for a given cell from a result set
class ObjectValueReader {
    private final ResultSet resultSet;
    private final MetaColumn metaColumn;
    private final int position;

    public ObjectValueReader(ResultSet resultSet, MetaColumn metaColumn, int position) {
        this.resultSet = resultSet;
        this.metaColumn = metaColumn;
        this.position = position;
    }

    public Object read() throws SQLException, IOException {
        if (metaColumn.getTypeOriginal().equals("ROWID")) return null;

        int dataType = getDataType(metaColumn);
        Object value = switch (dataType) {
            case Types.CHAR, Types.VARCHAR -> resultSet.getString(position);
            case Types.CLOB -> resultSet.getClob(position);
            case Types.SQLXML -> resultSet.getSQLXML(position);
            case Types.NCHAR, Types.NVARCHAR -> resultSet.getNString(position);
            case Types.NCLOB -> resultSet.getNClob(position);
            case Types.BINARY, Types.VARBINARY -> resultSet.getBytes(position);
            case Types.BLOB -> resultSet.getBlob(position);
            case Types.DATALINK -> resultSet.getURL(position);
            case Types.BOOLEAN -> resultSet.getBoolean(position);
            case Types.SMALLINT -> resultSet.getInt(position);
            case Types.INTEGER -> resultSet.getLong(position);
            case Types.BIGINT -> {
                BigDecimal bd = resultSet.getBigDecimal(position);
                yield bd == null ? null : bd.toBigIntegerExact();
            }
            case Types.DECIMAL, Types.NUMERIC -> resultSet.getBigDecimal(position);
            case Types.REAL -> resultSet.getFloat(position);
            case Types.FLOAT, Types.DOUBLE -> resultSet.getDouble(position);
            case Types.DATE -> resultSet.getDate(position);
            case Types.TIME -> resultSet.getTime(position);
            case Types.TIMESTAMP -> resultSet.getTimestamp(position);
            case Types.OTHER, Types.STRUCT -> resultSet.getObject(position);
            case Types.ARRAY -> resultSet.getArray(position);
            default -> throw new SQLException(
                    "Invalid data type " + dataType + " (" + SqlTypes.getTypeName(dataType) + ") encountered!"
            );
        };

        return resultSet.wasNull() ? null : value;
    }


    // TODO: this method should be moved to MetaColumn in SiardAPI
    int getDataType(MetaColumn mc) throws IOException {
        int iDataType = mc.getPreType();
        if (mc.getCardinality() >= 0) iDataType = Types.ARRAY;
        MetaType mt = mc.getMetaType();
        if (mt != null) {
            CategoryType cat = mt.getCategoryType();
            if (cat == CategoryType.DISTINCT) iDataType = mt.getBasePreType();
            else iDataType = Types.STRUCT;
        }
        return iDataType;
    }
}
