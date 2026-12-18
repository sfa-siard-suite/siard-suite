# Design

## Context

See proposal.md - Why. Today `frontend-shared/src/i18n` sets the language once, when the module is imported, with `startLanguage(navigator)`. The local and the remote frontend share that code. The agent listens on a random port (`quarkus.http.port=0`), so the browser origin, and with it any browser storage, changes with every launch. The agent already has one SQLite file (`AppDatabase`) for saved connections and recent files, with a store-and-resource pattern (`recent/`: store interface, SQLite store, store exception, resource).

## Goals / Non-Goals

**Goals:**
- The stored language is known before the first application text is rendered.
- The remote frontend behaves exactly as before.

**Non-Goals:**
- A general settings framework. `GET /api/settings` returns one field, and more fields are added when a later change needs them.
- Pushing a language change to other windows of the same agent: they pick it up on their next start.

## Decisions

### D1: Store the language in the agent's SQLite file

A `settings` table (`key TEXT PRIMARY KEY, value TEXT NOT NULL`) in `AppDatabase`, created with `CREATE TABLE IF NOT EXISTS` like the existing tables, so an existing file gains it on upgrade. The `language` key holds the code. A `settings` package follows the `recent/` pattern: `SettingsStore` interface, `SqliteSettingsStore`, `SettingsStoreException`, `SettingsResource`.

- *Alternative: `localStorage`.* Rejected: the origin changes with every port, so the value is gone on the next launch (the reason D12 of `add-local-web-app-setup` gave for not persisting).
- *Alternative: a typed `language` column in a one-row table.* Rejected: a key-value table takes later settings without a schema change, and the store still validates the language.

This reverses the "not persisted" part of D12 of `add-local-web-app-setup`.

### D2: API shape

`GET /api/settings` → `200 {"language": "de" | null}`; `PUT /api/settings/language` with `{"language": "de"}` → `204`. The language is an enum in the OpenAPI description (`de`, `fr`, `it`, `en`), so the generated client type is the union and a wrong value is a 400 problem response from the existing error format. `language` is marked required (and nullable), so the frontend needs no fallback for a missing field. A store failure answers 500 through the existing error mapping.

- *Alternative: `PUT /api/settings` with the whole object.* Rejected: with one field it is the same, and a per-setting path keeps later settings from overwriting each other.

### D3: Wait for the stored language before rendering (decision A)

`main.tsx` asks `GET /api/settings` before `createRoot(...).render`. With an answer that has a language, it calls `i18n.changeLanguage(language)` first. Any failure (401, 500, network) and `null` leave the browser language that `frontend-shared` already set. Until then the window shows nothing: the request goes to localhost and takes milliseconds, and a spinner would only flash. On `/launch-failed` the request is skipped, because there is no session (the 401 would also be harmless).

- *Alternative: render at once and switch when the answer arrives (B).* Rejected by the user: users with a stored language would see the other language flash at every start.
- *Alternative: the agent writes the language into `index.html`.* Rejected: it couples static serving to the settings store and needs HTML rewriting, for a gain of one localhost request.

The typed `fetchClient` is used instead of TanStack Query, because the request runs before React and the query client exist; `fetchClient` does not need either. The `frontend-shared` i18n module is unchanged, apart from its comment, which no longer says the language is never stored.

### D4: Language menu

A `LanguageMenu` component in the local frontend, placed in the toolbar before Info, only when `navigation` is true (so not on `/launch-failed`). It is an MUI `Button` (text `t("menu.item.language")`, with the `Language` (globe) icon from `@mui/icons-material`, already a dependency; not `Translate`, whose 文A glyph means "translate this" and shows a script the app does not offer) opening an MUI `Menu`. The current language is the `selected` item with a check icon. The names are a fixed list in the component (`Deutsch`, `Français`, `Italiano`, `English`), not translation keys, because they do not depend on the current language.

Choosing an item calls `i18n.changeLanguage` first, then the `PUT`, so the switch never waits for the agent. Only one `PUT` runs at a time, so the agent stores the last choice: a choice made while one runs waits, a later one replaces it, and only the last choice shows a failure. A 401 shows `session.missing`; any other failure shows a new text `language.saveError` ("The language could not be saved. It applies only until SIARD Suite is closed."). Both appear in a `Snackbar` with an `Alert`, because the menu has no page area of its own.

`menu.item.language` is taken over from the desktop texts unchanged (`Language`, `Sprache`, `Langue`, `Linguaggio`), as D12 of `add-local-web-app-setup` prescribes for desktop texts. `language.saveError` is a new text, translated into all four languages.

At 360 px the button shows only the icon (the text is hidden below the `sm` breakpoint and kept as `aria-label`), so the button and Info fit next to the title.

### D5: `<html lang>` follows the interface language

The local frontend sets `document.documentElement.lang` on start and on every `languageChanged` event of i18next, so screen readers and the browser's spell checking use the interface language. This is local only, to keep the remote app unchanged.

### D6: Deviations from the desktop app

To be added to `docs/sad/web-app-differences-from-desktop.md`:
- **Stored language.** Web app: the chosen language is stored and used on the next start; without a choice the browser's language is used. Desktop: always starts in the system language. Reason: issue #244 asks for it. Applies to: local app.
- **Language names.** Web app: each language is named in its own language. Desktop: the names are translated into the current language ("Tedesco" in Italian). Reason: a user who switched to a language they cannot read still finds their own. Applies to: local app.
- **Separate menu.** Web app: the language menu is its own toolbar menu. Desktop: a submenu of the main menu. Reason: decided for this change; the web toolbar has no main menu. Applies to: local app.

## Risks / Trade-offs

- [The agent hangs instead of answering `GET /api/settings`, so the window stays empty] → An agent that does not answer cannot serve the app either. No timeout is added; if this ever happens in practice, a short timeout falling back to the browser language is a small change in `main.tsx`.
- [A second window of the same agent keeps the old language until it is restarted] → Accepted (Non-Goals). The stored value is always the last choice, so the next start is right.
## Migration Plan

None needed: an existing application database gains the `settings` table on the first start of the new version, and until a language is chosen the behaviour is the old one. Rolling back to an older version leaves an unused table.
