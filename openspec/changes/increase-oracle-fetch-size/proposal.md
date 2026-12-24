# Proposal

## Why

Issue #284: archiving an Oracle table with 2'147'483'648 rows took SIARD Suite 14 h 46 min; DBPTK needed 4 h 57 min for the same table on the same system. SIARD Suite never sets a fetch size for Oracle, so the driver uses its default of 10 rows per round trip (still the default in 19.33). The gap of about 16.5 µs per row would mean about 165 µs per round trip, which is plausible on a LAN but not proven. Users cannot work around it: the driver rejects `?defaultRowPrefetch=1000` in the reporter's URL.

## What Changes

- Measure first: archive with fetch sizes 10, 100 and 1000 and confirm that round trips are the main cost. If they are not, stop; the fix is then a different one.
- Connections opened through the Oracle wrapper driver (CLI, desktop app, local web agent) fetch 100 rows per round trip by default, unless the caller sets its own value. The measurement can raise the value to 1000 (design D2).
- No change to the SIARD format, the CLI options or the UI.

Out of scope:
- A `--fetch-size` CLI option, as suggested in the issue. It would add public CLI surface; it gets its own change if no single default fits.
- MySQL, which fetches one row per round trip (`MySqlDriver`, listed as a risk in `docs/sad/software-architecture-documentation.md`).
- Speeding up the per-row work outside the driver.

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `oracle-archive-export`: adds a requirement on how many rows are fetched per round trip. The capability is introduced by `upgrade-oracle-jdbc-driver`, which must be archived before this change.

## Impact

- **`jdbc-oracle`**: `OracleDriver.connect`.
- **Memory**: the driver buffers up to 100 instead of 10 rows; the measurement covers the wide-row case.
- **Other queries**: the default also applies to metadata queries and to restore, which use the same connection.
- **Tests**: new tests in `jdbc-oracle` and `siard-cmd` (`integrationTestOracle`).
- **Branch**: builds on `fix/oracle-row-count-overflow` (driver 19.33) and is merged after it.
