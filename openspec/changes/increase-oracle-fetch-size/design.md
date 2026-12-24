# Design

## Context

- `PrimaryDataTransfer.openTable()` creates the SELECT statement for every DBMS and sets no fetch size. PostgreSQL sets 100 in its statement wrapper, MySQL sets 1 as a connection property in `MySqlDriver.connect`, Oracle sets nothing.
- `ojdbc10` 19.33.0.0: `defaultRowPrefetch` defaults to 10, `oracle.jdbc.defaultLobPrefetchSize` to 4000 (read from the constants in the driver jar).
- The CLI, the desktop app and the local web agent all connect through `OracleDriver.connect` (`upgrade-oracle-jdbc-driver`, design D6).
- Reported times (#284), and estimates that assume round trips cause the whole gap to DBPTK:

| Fetch size | Per row | 2^31 rows |
|---|---|---|
| 10 (measured by the reporter) | 24.8 µs | 14.8 h |
| 100 (estimate) | about 10 µs | about 6 h |
| 1000 (estimate) | about 8.5 µs | about 5 h |

## Goals / Non-Goals

**Goals:** remove most round trips when archiving Oracle tables, with bounded memory.

**Non-Goals:** a user-facing setting, other DBMS, a fetch size computed per table.

## Decisions

### D1: Connection property in `OracleDriver.connect`
Set `defaultRowPrefetch` with `putIfAbsent`, creating the `Properties` when `info` is null. It is the pattern of `MySqlDriver.connect`, reaches every statement of the three applications and keeps a value the caller set.
Alternatives: the constructor of `OracleStatement`, as for PostgreSQL — it cannot tell a caller's connection-level value from the driver default; `openTable` — shared by all DBMS, would need driver checks.
`OracleDataSource` is used only by tests and stays unchanged.

### D2: 100 rows, unless the measurement justifies 1000
100 removes 90 % of the round trips and matches PostgreSQL. Decide from the measurement:
- **Stop and report to the user** if 100 is less than 30 % faster than 10 on the narrow table with 0.2 ms added latency. Round trips are then not the main cost.
- **Use 1000** only if it is at least 20 % faster than 100 on that same run and the wide table archives with a 512 MB heap.
- **Otherwise use 100**, provided the wide table archives with a 512 MB heap. If it does not, stop and report.

### D3: Measurement
A temporary test in `siard-cmd/src/integrationTest`, not committed. It opens the connection through `OracleDriver.connect` with `defaultRowPrefetch` set to each value (this works without the fix), then runs `MetaDataFromDb` and `PrimaryDataFromDb` as `SiardFromDb` does.
- Narrow table: 5'000'000 rows, one `CHAR(1)` column, as in the issue.
- Wide table: 2'000 rows, 50 `VARCHAR2(4000)` columns, all full (about 400 MB).
- LOB table: 5'000 rows, one CLOB and one BLOB of 10 KB each.
- Latency: none, and 0.2 ms added with `tc netem` from a helper container that shares the database container's network. No new dependency.
- Heap: 512 MB. Each combination runs once as warm-up and three times measured; the median counts.

## Risks / Trade-offs

- [Many wide columns times 100 rows need much heap] → the wide table checks a near-worst case at 512 MB.
- [LONG and LONG RAW columns] → Oracle documents that the driver reads such result sets row by row, so they do not get faster; a spec scenario checks their values.
- [LOB tables gain less, as values beyond the prefetched part need their own round trips] → accepted; the LOB table shows how much.
- [Restore uses the same connection default] → `integrationTestOracle` covers it.

## Migration Plan

None. Rollback is reverting the commit.

## Measurement results

(filled in by task 1.2)
