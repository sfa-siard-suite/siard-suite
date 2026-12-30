# Tasks

## 1. Overflow check before the upgrade

- [x] 1.1 Add a test in `jdbc-oracle/src/test/java/ch/admin/bar/siard2/jdbc/` that opens a connection through the wrapper (`OracleDriver`) to the Testcontainers XE 21 image, runs the 2.5-billion-row cross join from design D3 with fetch size 10'000 (fetch size 10 would need 250 million round trips) and asserts that `next()` returns 2'500'000'000 rows. It runs only when the environment variable `ORACLE_ROW_OVERFLOW_TEST=true` is set (`@EnabledIfEnvironmentVariable`; a `-D` on the Gradle command line would not reach the test JVM), so `:jdbc-oracle:test` skips it; verify that `./gradlew :jdbc-oracle:test` reports it as skipped
- [x] 1.2 Run the test by hand against the old `ojdbc7.jar` and record the count it stops at in this task (expected 2'147'480'000, the largest multiple of 10'000 below `Integer.MAX_VALUE`, confirming the cause of #278). If the count is 2'500'000'000, stop and report to the user: the driver is then not the cause Result (2026-12-23): read 2147480000 of 2500000000 rows with no error. With Java assertions on (Gradle default) the old driver instead fails with `fetchedRowCount: -1794967296`, the int overflow.

## 2. Driver upgrade

- [x] 2.1 In `gradle/libs.versions.toml` set `oracle-ojdbc = "19.33.0.0"`, add `oracle-ojdbc10 = { module = "com.oracle.database.jdbc:ojdbc10", … }` and keep `oracle-xdb` / `oracle-xmlparser` at `com.oracle.ojdbc` 19.3.0.0 under their own version `oracle-xml` (design D2); in `jdbc-oracle/build.gradle.kts` replace `api(files("lib/ojdbc7.jar"))` with `api(libs.oracle.ojdbc10)` and remove the `flatDir` repository; delete `jdbc-oracle/lib/ojdbc7.jar`. Verify with `./gradlew :jdbc-oracle:dependencies --configuration runtimeClasspath` that the driver is 19.33.0.0 and the helpers 19.3.0.0, also in `:siard-web:local:backend`
- [x] 2.2 Make `jdbc-oracle` compile against the new driver, changing only what the compiler rejects (design Risks: keep error messages and conversions as they are); record each replaced class with a one-line reason in design.md. Verify with `./gradlew :jdbc-oracle:compileJava :jdbc-oracle:compileTestJava`
- [x] 2.3 Replace `jdbc-oracle/doc/licenses/licenceOracle.txt` with the Oracle Free Use Terms and Conditions text (design D4) and verify that the file names the FUTC
- [x] 2.4 Run the test from 1.1 by hand with the new driver and record the count in this task; it must be 2'500'000'000 (spec scenario "Result set with more than 2^31−1 rows is read completely"). If it is not, stop and ask the user about the 23.x fallback (design D1) Result (2026-12-23): read 2500000000 rows with `ojdbc10` 19.33.0.0.

## 3. Native driver stays registered (design D6)

- [x] 3.1 Add `BaseDriver.register(driver, wrappedClassName, url, keepWrappedRegistered)` in `jdbc-base` and call it with `true` from `OracleDriver.register()`; the existing overload keeps its behaviour for the other DBMS. Verify with `./gradlew :jdbc-base:compileJava :jdbc-oracle:compileJava`
- [x] 3.2 Add `OracleDriverRegistrationTest` in `jdbc-oracle` for the spec scenarios "Native driver keeps working after the wrapper is loaded" and "Rejected password through the wrapper"; verify it compiles with `./gradlew :jdbc-oracle:compileTestJava`
- [x] 3.3 Add the static `SiardConnection.connect(driverClassName, url, user, password)` in `siard-cmd` and use it in `DatabaseConnectionFactory` (siard-suite-app) and `JdbcPreviewLoader` (siard-web/local/backend) instead of `DriverManager.getConnection`; extend `OracleRowExportIT` with the scenario "Wrapper connection from every component" through `SiardConnection.connect`. Verify with `./gradlew :siard-suite-app:compileJava :siard-web:local:backend:compileJava :siard-cmd:compileIntegrationTestJava`
- [x] 3.4 With the user's approval of the matrix in design D6: rename `OracleDriverTester` to `OracleDriverTest`, modernise it (no prefixes, no catch-and-`fail`) and change its setup to connect through the wrapper driver instead of `DriverManager`, keeping all assertions. Verify with `./gradlew :jdbc-oracle:compileTestJava`

## 4. Regression and spec scenarios

- [x] 4.1 Add to `siard-cmd/src/integrationTest/java/ch/admin/bar/siard2/cmd/oracle/` an integration test for the scenario "Table rows are archived completely": a 3-row table, `archive` exits with 0, the table XML holds 3 `<row>` elements, `SIARD.xml` declares `<rows>3</rows>` and the output contains `Total: 3 records`
- [x] 4.2 Add an integration test for the scenario "Wrong credentials do not leak into the output": `archive` with a wrong password exits non-zero, reports the login failure, and the captured output and log contain no password
- [x] 4.3 Run `./gradlew :jdbc-oracle:test` (its own command) and verify that it passes without changing existing assertions
- [x] 4.4 Run `./gradlew :siard-cmd:integrationTestOracle` (its own command) and verify that it passes, including `OracleTypeExportRegressionIT` and `OracleUploadDownloadSiardProjectIT`, without changing existing assertions
- [x] 4.5 Run `./gradlew :siard-web:check` and verify that the module-boundary checks still pass (the remote backend must not pull in the new driver)
- [x] 4.6 Add a `CHANGELOG.md` entry under "Next Release" → "Fix": Oracle tables with more than 2'147'483'647 rows lost rows when archived (#278), fixed by updating the Oracle JDBC driver to 19.33

## 5. User verification

- [x] 5.1 User step: CI on the pull request runs the `jdbc-oracle` tests and `integrationTestOracle` (both on Ubuntu only); check that both jobs are green
- [x] 5.2 User step: ask the reporter of #278 to archive `SIARD3.TABLE_1` again with a build of this branch (`archive -l=10 -q=120`) and check that the log reports `Total: 2'147'483'648 records` and `table0.xml` holds 2'147'483'648 `<row>` elements

## Workflow follow-up

- Archive the change after review and merge.
