// The user-defined types and routines of the siard-api test archives, as their own requests
// return them (spec requirement "Type and routine details"), without their index.

const attribute = (
  name: string,
  position: number,
  fields: Record<string, unknown>,
) => ({
  name,
  position,
  type: null,
  typeSchema: null,
  typeName: null,
  typeOriginal: null,
  nullable: true,
  defaultValue: null,
  cardinality: null,
  description: null,
  ...fields,
});

const parameter = (name: string, position: number, type: string) => ({
  name,
  position,
  mode: "IN",
  type,
  typeSchema: null,
  typeName: null,
  typeOriginal: null,
  cardinality: null,
  description: null,
});

/** sample.siard, schema SampleSchema. */
export const SAMPLE_TYPES = [
  {
    name: "TDISTINCT",
    category: "distinct",
    instantiable: true,
    final: true,
    base: "INTEGER",
    description: null,
    attributes: [],
  },
  {
    name: "TUDTS",
    category: "udt",
    instantiable: true,
    final: true,
    base: null,
    description: null,
    attributes: [
      attribute("TABLEID", 1, { type: "INTEGER" }),
      attribute("TRANSCRIPTION", 2, { type: "CLOB" }),
      attribute("SOUND", 3, { type: "BLOB" }),
    ],
  },
  {
    name: "TUDTC",
    category: "udt",
    instantiable: true,
    final: true,
    base: null,
    description: null,
    attributes: [
      attribute("ID", 1, { type: "INTEGER" }),
      attribute("NESTEDROW", 2, {
        typeSchema: "SampleSchema",
        typeName: "TUDTS",
      }),
    ],
  },
];

/**
 * sample.siard, schema SampleSchema; the source of `compare` as sample-datalink-2-2.siard stores
 * it, with its line breaks.
 */
export const SAMPLE_ROUTINES = [
  {
    name: "digest",
    specificName: "digest",
    characteristics: null,
    returnType: null,
    source: null,
    body: null,
    description: null,
    parameters: [parameter("i", 1, "INTEGER")],
  },
  {
    name: "compare",
    specificName: "compare",
    characteristics: null,
    returnType: "INTEGER",
    source: [
      "int iCompare = 0;",
      "if (s1 < s2)",
      "  iCompare = -1;",
      "else if (s1 > s2)",
      "  iCompare = 1;",
      "return iCompare;",
    ].join("\r\n"),
    body: null,
    description: null,
    parameters: [
      parameter("s1", 1, "VARCHAR(256)"),
      parameter("s2", 2, "VARCHAR(256)"),
    ],
  },
];
