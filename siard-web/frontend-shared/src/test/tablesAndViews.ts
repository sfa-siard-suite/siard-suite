// The tables and views of sample.siard (siard-api test resources), as their own requests return
// them (spec requirement "Schema, table and view structure"), without their index.

/** 4 rows, these 25 columns. */
export const TSIMPLE = {
  name: "TSIMPLE",
  description: "Sample table with all predefined SQL data types",
  rows: 4,
  columns: [
    "CCHAR",
    "CVARCHAR",
    "CCLOB",
    "CNCHAR",
    "CNCHAR_VARYING",
    "CNCLOB",
    "CXML",
    "CBINARY",
    "CVARBINARY",
    "CBLOB",
    "CNUMERIC",
    "CDECIMAL",
    "CSMALLINT",
    "CINTEGER",
    "CBIGINT",
    "CFLOAT",
    "CREAL",
    "CDOUBLE",
    "CBOOLEAN",
    "CDATE",
    "CTIME",
    "CTIMESTAMP",
    "CINTERVALYEAR",
    "CINTERVALDAY",
    "CINTERVALSECOND",
  ],
};

export const TCOMPLEX = {
  name: "TCOMPLEX",
  description:
    "Sample table with DISTINCT, ROW, ARRAY and UDT types and recursion",
  rows: 2,
  columns: ["ID", "CARRAY", "CUDT", "CDISTINCT", "CXML"],
};

export const SAMPLE_TABLES = [TSIMPLE, TCOMPLEX];

const column = (position: number, name: string, type: string | null) => ({
  position,
  name,
  type,
  cardinality: null,
});

/** Its column CONTENT has the user-defined type TUDTS, so no SQL type. */
export const SAMPLE_VIEW1 = {
  name: "VIEW1",
  description: null,
  query: null,
  queryOriginal: "SELECT * FROM SOMETABLE WHERE SOMECONDITION",
  rows: 0,
  columns: [
    column(1, "ID", "INTEGER"),
    column(2, "NAME", "VARCHAR(256)"),
    column(3, "CONTENT", null),
  ],
};

/** Stores only its original query. */
export const SAMPLE_VIEW2 = {
  name: "VIEW2",
  description: "Projection of SOMETABLE",
  query: null,
  queryOriginal: "SELECT COL1, COL2 FROM SOMETABLE",
  rows: 0,
  columns: [column(1, "ID", "INTEGER"), column(2, "NAME", "VARCHAR(256)")],
};

export const SAMPLE_VIEWS = [SAMPLE_VIEW1, SAMPLE_VIEW2];
