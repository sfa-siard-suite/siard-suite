# Tasks

## 1. Measurement

- [x] 1.1 Write the temporary benchmark from design D3 in `siard-cmd/src/integrationTest/java/ch/admin/bar/siard2/cmd/oracle/` (do not commit it); verify with `./gradlew :siard-cmd:compileIntegrationTestJava`
- [x] 1.2 Run it with fetch sizes 10, 100 and 1000 through `./gradlew :siard-cmd:integrationTestOracle --tests '*<class name>'` (its own command) and record the medians, and whether the wide table archives with 512 MB, in design.md under "Measurement results"
- [x] 1.3 Apply the rule in design D2 and record the chosen value there. If the rule says stop, report to the user and do not continue. Delete the benchmark and verify with `git status` that it is gone

## 2. Fix

- [x] 2.1 Add `OracleFetchSizeTest` in `jdbc-oracle/src/test/java/ch/admin/bar/siard2/jdbc/`: the default is the value from 1.3, also for a statement created with type, concurrency and holdability as in `openTable`, and the spec scenario "Fetch size set by the caller is kept". Verify that the default test fails before the fix
- [x] 2.2 Set `defaultRowPrefetch` in `OracleDriver.connect` (design D1); verify that `./gradlew :jdbc-oracle:test --tests '*OracleFetchSizeTest'` passes
- [x] 2.3 Verify that `OracleDriverRegistrationTest.rejected_password_through_the_wrapper` covers the scenario "Rejected password with the default fetch size" (it sets no fetch size) and passes unchanged

## 3. Archive scenarios and regression

- [x] 3.1 Add `OracleFetchSizeIT` in `siard-cmd/src/integrationTest/java/ch/admin/bar/siard2/cmd/oracle/` for the scenario "Archiving a table needs one fetch per 1'000 rows", reading `V$SQL.FETCHES` as a privileged user
- [x] 3.2 Add the scenario "Large object and LONG values stay with their row across batches" to `OracleFetchSizeIT`
- [x] 3.3 Run `./gradlew :jdbc-oracle:test` (its own command) and verify that it passes without changing existing assertions
- [x] 3.4 Run `./gradlew :siard-cmd:integrationTestOracle` (its own command) and verify that it passes without changing existing assertions
- [x] 3.5 Add a `CHANGELOG.md` entry under "Next Release" → "Fix": archiving Oracle tables is faster because more rows are fetched per round trip (#284)

## 4. User verification

- [x] 4.1 User step: check that the `jdbc-oracle` tests and `integrationTestOracle` are green in CI on the pull request
- [x] 4.2 User step: ask the reporter of #284 to archive `SIARD3.TABLE_1` again with a build of this branch and compare the time in the log's `Total:` line with 53'158'756 ms. Not done yet, deferred by the user on 2026-12-29: the reporter is on holiday and needs a release to test; follow up in #284 after the release

## Workflow follow-up

- Archive `upgrade-oracle-jdbc-driver` first, then this change, after review and merge.
