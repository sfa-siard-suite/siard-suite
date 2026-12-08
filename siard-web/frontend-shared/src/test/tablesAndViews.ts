// The tables and views of sample.siard (siard-api test resources), as their own requests return
// them (spec requirement "Schema, table and view structure"), without their index.

/**
 * A column as the table and view requests return it, at its 0-based place in the list: `position`
 * is 1-based, the other fields as the archive sets them.
 */
const column = (
  index: number,
  name: string,
  type: string | null,
  fields: Record<string, unknown> = {},
) => ({
  position: index + 1,
  name,
  type,
  typeSchema: null,
  typeName: null,
  typeOriginal: null,
  nullable: true,
  defaultValue: null,
  cardinality: null,
  lobFolder: null,
  mimeType: null,
  description: null,
  lob: false,
  ...fields,
});

/** 4 rows, these 25 columns. */
export const TSIMPLE = {
  name: "TSIMPLE",
  description: "Sample table with all predefined SQL data types",
  rows: 4,
  columns: [
    column(0, "CCHAR", "CHARACTER", { nullable: false }),
    column(1, "CVARCHAR", "VARCHAR(256)"),
    column(2, "CCLOB", "CLOB(4M)"),
    column(3, "CNCHAR", "NCHAR"),
    column(4, "CNCHAR_VARYING", "NCHAR VARYING(256)"),
    column(5, "CNCLOB", "NCLOB(4G)"),
    column(6, "CXML", "XML"),
    column(7, "CBINARY", "BINARY", { lob: true }),
    column(8, "CVARBINARY", "VARBINARY(256)", { lob: true }),
    column(9, "CBLOB", "BLOB", { lob: true }),
    column(10, "CNUMERIC", "NUMERIC(10, 3)"),
    column(11, "CDECIMAL", "DECIMAL"),
    column(12, "CSMALLINT", "SMALLINT"),
    column(13, "CINTEGER", "INTEGER", { nullable: false }),
    column(14, "CBIGINT", "BIGINT"),
    column(15, "CFLOAT", "FLOAT(7)"),
    column(16, "CREAL", "REAL"),
    column(17, "CDOUBLE", "DOUBLE PRECISION"),
    column(18, "CBOOLEAN", "BOOLEAN"),
    column(19, "CDATE", "DATE"),
    column(20, "CTIME", "TIME(3)"),
    column(21, "CTIMESTAMP", "TIMESTAMP(9)"),
    column(22, "CINTERVALYEAR", "INTERVAL YEAR(2) TO MONTH"),
    column(23, "CINTERVALDAY", "INTERVAL DAY TO MINUTE"),
    column(24, "CINTERVALSECOND", "INTERVAL SECOND(2, 5)"),
  ],
};

export const TCOMPLEX = {
  name: "TCOMPLEX",
  description:
    "Sample table with DISTINCT, ROW, ARRAY and UDT types and recursion",
  rows: 2,
  columns: [
    column(0, "CID", "INTEGER", { nullable: false }),
    column(1, "CDISTINCT", null, {
      typeSchema: "SampleSchema",
      typeName: "TDISTINCT",
    }),
    column(2, "CUDTS", null, { typeSchema: "SampleSchema", typeName: "TUDTS" }),
    column(3, "CARRAY", "VARCHAR(256)", { cardinality: 4 }),
    column(4, "CUDTC", null, { typeSchema: "SampleSchema", typeName: "TUDTC" }),
  ],
};

export const SAMPLE_TABLES = [TSIMPLE, TCOMPLEX];

/** Its column CONTENT has the user-defined type TUDTS, so no SQL type. */
export const SAMPLE_VIEW1 = {
  name: "VIEW1",
  description: null,
  query: null,
  queryOriginal: "SELECT * FROM SOMETABLE WHERE SOMECONDITION",
  rows: 0,
  columns: [
    column(0, "ID", "INTEGER"),
    column(1, "NAME", "VARCHAR(256)"),
    column(2, "CONTENT", null, {
      typeSchema: "SampleSchema",
      typeName: "TUDTS",
    }),
  ],
};

/** Stores only its original query. */
export const SAMPLE_VIEW2 = {
  name: "VIEW2",
  description: "Projection of SOMETABLE",
  query: null,
  queryOriginal: "SELECT COL1, COL2 FROM SOMETABLE",
  rows: 0,
  columns: [column(0, "ID", "INTEGER"), column(1, "NAME", "VARCHAR(256)")],
};

export const SAMPLE_VIEWS = [SAMPLE_VIEW1, SAMPLE_VIEW2];
