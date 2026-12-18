# Proposal

## Why

The local web app always starts in the browser's language and offers no way to change it, so a user whose browser is set to another language cannot work in their own (issue #244, "I switch the language; the app remembers it on the next start"). The rest of #244 (user manual, log file, quit) is left for later changes; the manual waits for its rewrite.

## What Changes

- A language menu of its own in the toolbar of the local web app, next to Info, listing German, French, Italian and English, each named in its own language, with the current one marked. Choosing one switches all texts at once.
- The chosen language is stored by the agent and used on every later start. Without a stored language the app keeps today's behaviour: the browser's preferred language if supported, otherwise English.
- On start the frontend waits for the stored language before it shows anything, so no text is shown in the wrong language first.
- New API: `GET /api/settings` and `PUT /api/settings/language`, behind the existing session check.
- The interface language is now persisted; decision D12 of `add-local-web-app-setup` said it is not. The desktop app does not remember the language either, so this is a recorded deviation.

Out of scope: the remote web app (it keeps the browser language, unchanged), live update of other windows of the same agent, help, log file and quit menus.

## Capabilities

### New Capabilities

_None._

### Modified Capabilities

- `local-web-ui`: the requirement "Interface language" changes from "browser language, never persisted" to "stored language, otherwise browser language"; new requirements for the language menu and for storing the language through the API.

## Impact

- `siard-web/local/backend`: a `settings` table in `AppDatabase`, a settings store and REST resource; OpenAPI description and generated client types updated.
- `siard-web/local/frontend`: start-up waits for the stored language (`main.tsx`), language menu in the toolbar (`App.tsx`), `<html lang>` follows the interface language.
- `siard-web/frontend-shared`: the translation key `menu.item.language` taken over from the desktop texts; the comment on `startLanguage()` updated. Behaviour unchanged, so the remote app is not affected.
- Docs: `docs/sad/web-app-differences-from-desktop.md` gains the entries for the stored language and the language names.
- No new dependencies. Works the same on Windows, macOS and Linux (the store is the existing per-OS SQLite file).
