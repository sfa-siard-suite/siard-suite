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

### D2: XML helpers stay at `com.oracle.ojdbc` 19.3.0.0
`xdb` and `xmlparserv2` (XMLTYPE support) keep their current group and version, with their own catalog entry `oracle-xml`. Their 19.33 versions exist only under `com.oracle.database.xml`, and the Quarkus BOM of the local web agent manages that group: it forces 23.26.2 in the agent's enforced Quarkus configurations, where a `strictly` pin fails the build. The old group is not managed, so CLI, desktop and web agent run the same driver 19.33 with helpers 19.3, both from the 19c line (decided by the user). Before this change the helpers (19.3) and driver (12.1) did not match either.
Alternative: `com.oracle.database.xml` 19.33 — the web agent would run 23.26.2 helpers with the 19.33 driver, unlike CLI and desktop.

### D3: Overflow check with a generated result set, run by hand
A table with 2^31 rows needs hours and a lot of disk. A cross join of two `CONNECT BY LEVEL <= 50000` generators returns 2.5 billion rows from `dual` with no storage. A JUnit test in `jdbc-oracle` opens a wrapper connection, reads it with fetch size 10'000 and asserts the count. It unwraps the statement, because the wrapper's ISO SQL parser rejects `CONNECT BY`; the wrapper's `next()` returns the driver's result unchanged, so the row count is the driver's either way. The fetch size only changes where the old driver stops, not whether it overflows. It runs only when the environment variable `ORACLE_ROW_OVERFLOW_TEST=true` is set, so `test` skips it (it runs for a long time); it is run once by hand against the Testcontainers XE image and its result is recorded in tasks.md. The same test against the old jar is expected to stop at 2'147'480'000, which confirms the cause.
Alternative: rely on the reporter only — rejected, the fix would then be unverified until they rerun a multi-hour export.

### D4: Licence text
`jdbc-oracle/doc/licenses/licenceOracle.txt` holds the OTN licence of the old jar. The Maven driver is under the Oracle Free Use Terms and Conditions (FUTC); the file is replaced with that text. It is free to use and redistribute but not open source, as was the jar it replaces; the project's open-source-only rule is about new dependencies, and this one replaces an existing one under freer terms.

## Risks / Trade-offs

- [The 19.x driver removed or changed a class the wrapper uses (most likely `oracle.jdbc.driver.OracleSQLException`, an internal package)] → the compile step shows it; replace with the public equivalent (`java.sql.SQLException` / `oracle.jdbc.OracleDatabaseException`) without changing the error message the wrapper produces.
- [Value conversion differs (TIMESTAMP WITH (LOCAL) TIME ZONE, INTERVAL, ANYDATA, BFILE, XMLTYPE)] → `OracleTypeExportRegressionIT`, `OracleUploadDownloadSiardProjectIT` and the `jdbc-oracle` testers cover these types; they must pass unchanged. A failing assertion is a regression to fix in the wrapper, not a test to update.
- [19.x also has the overflow] → D3 shows it before release; fall back to 23.x per D1 with the user's consent.
- [Older Oracle servers (11.2–18c) are not tested in CI] → accepted; the driver's support matrix covers them and the test image stays at 21.

### D5: The wrapper compiles unchanged against the new driver
`jdbc-oracle` compiles unchanged against `ojdbc10` 19.33.0.0, including `oracle.jdbc.driver.OracleSQLException` and the `oracle.sql.*` types, so no class was replaced (task 2.2). Behaviour differences found by the tests are handled in D7. The licence file is the driver jar's own `META-INF/license.txt`.

### D6: The native Oracle driver stays registered; callers connect through the wrapper
The 19.x driver registers itself with a `DriverAction` that shuts down its socket-timeout `Timer`, query-timeout watchdog and thread pool when it is deregistered; the timer cannot be restarted ("Timer already cancelled" on the next connection). `BaseDriver.register` (jdbc-base) deregistered the native driver so that `DriverManager` hands out the wrapper. For Oracle it now keeps the native driver registered (new `register` overload with `keepWrappedRegistered`); other DBMS keep the old behaviour. `DriverManager.getConnection` would then return a native Oracle connection, so the callers that used it connect through the wrapper driver class instead: a static `SiardConnection.connect(driverClassName, url, user, password)` in `siard-cmd`, used by the desktop `DatabaseConnectionFactory` and the web agent's `JdbcPreviewLoader` (both already depend on `siard-cmd`, and both know the wrapper class from their DBMS registry). `siard-cmd` itself already connects through the wrapper class (`createValidConnection`).
Alternatives: remove the native registration by reflection without its `DriverAction` — needs `--add-opens java.sql/java.sql` in every launcher; drop the upgrade — leaves #278 unfixed (decided by the user).

Visible effect: `GET /api/system/info` lists `oracle.jdbc.OracleDriver` next to the wrapper (it is registered, as `org.postgresql.Driver` is). `SystemInfoIT` adds it to its exact expected list.

#### Coverage-equivalence matrix (OracleDriverTester)
Search for tests that rely on `DriverManager` returning the Oracle wrapper: `grep -rln DriverManager` over unit, backend and e2e tests. Hits with Oracle: `jdbc-oracle/.../legacy/OracleDriverTester.java` only (renamed to `OracleDriverTest.java` and modernised, with the user's approval) (`OracleRowExportIT` uses `DriverManager` only to create its fixture, native is fine; the other hits are other DBMS or SQLite).

| Replaced assertion | Replacement |
|---|---|
| `OracleDriverTester.setUp`: `DriverManager.getDriver(url)` / `DriverManager.getConnection(...)` return the wrapper | `setUp` instantiates `ch.admin.bar.siard2.jdbc.OracleDriver` and connects through it; `OracleDriverRegistrationTest` asserts the native driver stays registered and wrapper connections keep working (spec "Native driver keeps working after the wrapper is loaded") |
| `testWrapping`: driver class is `OracleDriver`, connection class is `OracleConnection` | unchanged assertions on the wrapper driver and the connection it returns |
| `testCompliant`, `testAcceptsURL`, `testVersion`, `testDriverProperties` | unchanged, on the wrapper driver instance |

### D7: Differences of the 19.33 driver found by the tests
- `ResultSetMetaData.getColumnClassName` returns `[B` for `RAW` (12.1: `byte[]`); `OracleResultSetMetaData` maps both.
- `DatabaseMetaData.getFunctionColumns` also returns packaged functions (12.1: standalone only). `MetaDataFromDb` keys routines by function name there, so overloads collided ("Only one parameter with the same name allowed per routine!"). `OracleDatabaseMetaData` passes catalog `""` (no package) when none is given, which keeps the archived metadata as before. Archiving parameters of packaged functions would be a change of its own.

## Migration Plan

No data or configuration migration. Users get the new driver with the next release. Rollback is reverting the commit.
