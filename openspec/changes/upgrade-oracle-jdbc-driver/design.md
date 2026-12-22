# Design

## Context

- `jdbc-oracle` compiles against a jar checked into the repository: `api(files("lib/ojdbc7.jar"))`, Oracle JDBC 12.1.0.1 for Java 7. Its runtime XML helpers come from Maven at a different version: `com.oracle.ojdbc:xdb` / `xmlparserv2` 19.3.0.0 (`gradle/libs.versions.toml`, `oracle-ojdbc`).
- The wrapper uses Oracle driver classes directly: `oracle.jdbc.OracleConnection`, `OracleResultSetMetaData`, `OracleClob`/`OracleNClob`/`OracleBfile`/`OracleStruct`/`OracleArray`/`OracleOpaque`, the `oracle.sql.*` value types (`BLOB`, `CLOB`, `NCLOB`, `BFILE`, `OPAQUE`, `ANYDATA`, `TIMESTAMP*`, `INTERVAL*`, `BINARY_*`) and `oracle.jdbc.driver.OracleSQLException` (`OracleConnection.java:17`).
- The Testcontainers tests (`:jdbc-oracle:test`, `:siard-cmd:integrationTestOracle`) run against `gvenzl/oracle-xe:21-slim-faststart`.
- Our row counting is `long` throughout (`PrimaryDataFromDb`, `PrimaryDataToDb`); the 2'147'483'640 in #278 is the largest multiple of the fetch size 10 below `Integer.MAX_VALUE`, which points to the driver's `int` row count.

## Goals / Non-Goals

**Goals:**
- Oracle tables with more than 2^31−1 rows are archived completely (spec `oracle-archive-export`).
- The driver comes from Maven Central like every other JDBC driver; no binary jar in the repository.

**Non-Goals:**
- Changing the wrapper's behaviour, type mapping or SQL. Edits are limited to what the new driver needs to compile and pass the existing tests.
- Moving the wrapper off the deprecated `oracle.sql.*` types while they still exist in the 19.x driver.
- Comparing fetched rows with `count(*)` (second part of #278).

## Decisions

### D1: Oracle JDBC 19.x (`ojdbc10` 19.33.0.0), not 23.x
The 19.x line is still maintained and supports Oracle Database 11.2 and later; the 23.x line supports only 19c and later. SIARD Suite archives legacy databases, so dropping older servers is not acceptable without a reason (decided by the user). `ojdbc10` over `ojdbc8`: both are the same driver code; `ojdbc10` is built for Java 10+ and we run on Java 21.
Alternative: 23.x (`ojdbc17`) — only if the overflow check (D3) fails with 19.x; then the server-support drop has to be decided again with the user.

### D2: XML helpers at the driver's version, in their current Maven group
`com.oracle.database.xml:xdb` and `xmlparserv2` 19.33.0.0, one shared version entry with the driver in `libs.versions.toml`. Mixing driver and XDB versions is unsupported by Oracle and is what we have today (12.1 vs 19.3).

### D3: Overflow check with a generated result set, run by hand
A table with 2^31 rows needs hours and a lot of disk. A cross join of two `CONNECT BY LEVEL <= 50000` generators returns 2.5 billion rows from `dual` with no storage. A JUnit test in `jdbc-oracle` reads it through the wrapper with fetch size 10'000 and asserts the count; the fetch size only changes where the old driver stops, not whether it overflows. It runs only when the system property `oracle.rowOverflowTest=true` is set, so `test` skips it (it runs for a long time); it is run once by hand against the Testcontainers XE image and its result is recorded in tasks.md. The same test against the old jar is expected to stop at 2'147'480'000, which confirms the cause.
Alternative: rely on the reporter only — rejected, the fix would then be unverified until they rerun a multi-hour export.

### D4: Licence text
`jdbc-oracle/doc/licenses/licenceOracle.txt` holds the OTN licence of the old jar. The Maven driver is under the Oracle Free Use Terms and Conditions (FUTC); the file is replaced with that text. It is free to use and redistribute but not open source, as was the jar it replaces; the project's open-source-only rule is about new dependencies, and this one replaces an existing one under freer terms.

## Risks / Trade-offs

- [The 19.x driver removed or changed a class the wrapper uses (most likely `oracle.jdbc.driver.OracleSQLException`, an internal package)] → the compile step shows it; replace with the public equivalent (`java.sql.SQLException` / `oracle.jdbc.OracleDatabaseException`) without changing the error message the wrapper produces.
- [Value conversion differs (TIMESTAMP WITH (LOCAL) TIME ZONE, INTERVAL, ANYDATA, BFILE, XMLTYPE)] → `OracleTypeExportRegressionIT`, `OracleUploadDownloadSiardProjectIT` and the `jdbc-oracle` testers cover these types; they must pass unchanged. A failing assertion is a regression to fix in the wrapper, not a test to update.
- [19.x also has the overflow] → D3 shows it before release; fall back to 23.x per D1 with the user's consent.
- [Older Oracle servers (11.2–18c) are not tested in CI] → accepted; the driver's support matrix covers them and the test image stays at 21.

## Migration Plan

No data or configuration migration. Users get the new driver with the next release. Rollback is reverting the commit.
