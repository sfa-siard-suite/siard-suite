# Tasks

## 1. Backend: stored interface language

- [x] 1.1 Add the `settings` table to `AppDatabase` and a `settings` package (`SettingsStore`, `SqliteSettingsStore`, `SettingsStoreException`) following `recent/` (design D1); verify with `SqliteSettingsStoreTest`: nothing stored reads empty, a second write replaces the first, and an existing database file without the table gains it.
- [x] 1.2 Add `SettingsResource` with `GET /api/settings` and `PUT /api/settings/language`, the language as an OpenAPI enum and `language` required and nullable (design D2); verify with `SettingsResourceTest` covering the scenarios "Nothing stored yet", "Store and read the language", "Invalid language rejected" and "Settings require a session" of requirement "Stored interface language".
- [x] 1.3 Add the scenario "Language survives a restart" to the packaged-agent tests in `src/integrationTest` (two `PackagedAgent` starts on the same `siard.agent.db`); verify with `./gradlew :siard-web:local:backend:quarkusIntTest`.
- [x] 1.4 Run `./gradlew :siard-web:local:backend:openApiUpdate` (with `JAVA_TOOL_OPTIONS=-Djava.io.tmpdir=$TMPDIR` in the sandbox) and regenerate the client types with `npm run gen:api` in `siard-web/local/frontend`; verify `openApiCheck` passes and `schema.d.ts` contains `/api/settings` with `language` as `"de" | "fr" | "it" | "en" | null`.

## 2. Frontend: start in the stored language

- [x] 2.1 In `main.tsx`, request `GET /api/settings` before rendering, skip it on `/launch-failed`, and switch i18next to a returned language; any failure or `null` keeps the browser language (design D3). Update the comment on `startLanguage()` in `frontend-shared`. Verify with tests for the scenarios of the modified requirement "Interface language": extend `language.test.tsx` (keep its existing assertions; their GIVEN gains "no language is stored") and add "Stored language wins over the browser language", "Stored language cannot be read" and "Start without a session".
- [x] 2.2 Set `<html lang>` on start and on every language change in the local frontend (design D5); verify with a test that switching to `fr` sets `document.documentElement.lang` to `fr`.

## 3. Frontend: language menu

- [x] 3.1 Add `menu.item.language` (desktop texts unchanged: Language, Sprache, Langue, Linguaggio) and the new `language.saveError` in all four JSON files of `frontend-shared`; verify `typecheck` passes.
- [x] 3.2 Add `LanguageMenu` to the toolbar before Info, only on application pages, with the fixed names, the marked current language, switch-then-store, and the 401 and error `Snackbar` (design D4); verify with tests for "Switch the language", "Language names do not depend on the current language", "Store fails", "Switch without a session" and "No menu on the rejected launch link page".
- [x] 3.3 Add an e2e test in `siard-web/local/frontend/e2e/` for "Narrow window" (360 px: menu button and Info visible, no horizontal scrolling) and "Choice survives a restart" (choose Français, restart the agent with the same database, French texts); verify with `./gradlew :siard-web:local:e2eTest`, run as its own command.

## 4. Documentation

- [x] 4.1 Add the three deviations of design D6 to `docs/sad/web-app-differences-from-desktop.md`; verify each entry has Web app, Desktop, Reason and Applies to.

## 5. Integration check

- [x] 5.1 Run `./gradlew :siard-web:check` and verify it passes, including the module boundary checks (the remote frontend is unchanged).
- [x] 5.2 User step: start the packaged local app on Windows (Edge app mode), choose Deutsch, close the window, start again and check the app starts in German without English text flashing first. The agent does not mark this done without the user's report.

## Workflow follow-up

- Archive the change after review; the archive also updates `openspec/specs/local-web-ui/spec.md`.
