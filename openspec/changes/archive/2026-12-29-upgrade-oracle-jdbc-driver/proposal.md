# Proposal

## Why

Issue #278: archiving an Oracle table with 2'147'483'648 rows wrote only 2'147'483'640 rows, with no error, while `SIARD.xml` declares 2'147'483'648. That is silent data loss. The bundled Oracle driver `jdbc-oracle/lib/ojdbc7.jar` (12.1.0.1, 2013) counts fetched rows in an `int`. Once the count passes `Integer.MAX_VALUE` (2'147'483'647), the driver reports that there are no more rows. Our own row counters are already `long`, so the fix is a current driver.

## What Changes

- Replace the bundled `ojdbc7.jar` (12.1.0.1) with the maintained 19.x Oracle JDBC driver from Maven Central (`com.oracle.database.jdbc:ojdbc10`, 19.33.0.0) and delete the jar from `jdbc-oracle/lib`.
- Keep the `xdb` and `xmlparserv2` runtime dependencies at `com.oracle.ojdbc` 19.3.0.0, the same 19c line as the driver (design D2).
- Adapt the `jdbc-oracle` wrapper wherever it uses Oracle-specific driver classes (`oracle.jdbc.*`, `oracle.sql.*`, `oracle.jdbc.driver.OracleSQLException`) that changed in the new driver.
- Keep the native Oracle driver registered in `DriverManager` (deregistering it shuts the new driver's timers down) and let the desktop app and the local web agent connect through the Oracle wrapper driver explicitly, as the CLI already does (design D6).
- Replace the Oracle driver licence text in `jdbc-oracle/doc/licenses` with the licence of the new driver.
- No change to the SIARD format, the CLI options or the UI.

Out of scope: comparing the number of fetched rows with `count(*)` and warning or failing on a mismatch (the second proposal in #278).

## Capabilities

### New Capabilities

- `oracle-archive-export`: How SIARD Suite exports primary data from Oracle. This change adds the requirement that every row of a table is archived, also beyond 2^31−1 rows.

### Modified Capabilities

(none: `siard-cli`, `siard-cli-distribution` and `system-info` do not depend on the driver version)

## Impact

- **`jdbc-oracle`**: `build.gradle.kts`, `lib/ojdbc7.jar` (removed), `doc/licenses`, and the wrapper classes that use Oracle driver classes: `OracleConnection`, `OracleResultSet`, `OracleResultSetMetaData`, `OracleArray`, `OracleBfileBlob`, `OracleMetaColumns`, `OracleDriver`, `OracleDataSource`, `OracleDataType`.
- **`jdbc-base`** (`BaseDriver.register`), **`siard-cmd`** (`SiardConnection`), **`siard-suite-app`** (`DatabaseConnectionFactory`), **`siard-web/local/backend`** (`JdbcPreviewLoader`): connection path, design D6.
- **`gradle/libs.versions.toml`**: new driver entry `oracle-ojdbc10`; `oracle-ojdbc` raised to 19.33.0.0; `xdb`/`xmlparserv2` get their own version entry `oracle-xml` (19.3.0.0).
- **Distribution**: `siard-cmd`, the desktop app and the local web agent ship the new driver (they reach it through `jdbc-oracle`). The remote web app is not affected; module boundaries already exclude the driver there.
- **Compatibility**: the 19.x driver still connects to Oracle Database 11.2 and later, so no supported server is dropped. The 23.x line would drop servers older than 19c; it stays the fallback if 19.x turns out not to fix the overflow (see design.md).
- **Tests**: `:jdbc-oracle:test` and `integrationTestOracle` (Testcontainers) must pass. The 2^31-row case is too slow for CI: it is checked once by hand with a generated result set of more than 2^31 rows, and by the reporter on their table.
