# Spec Delta

## MODIFIED Requirements

### Requirement: Language menu

The local frontend SHALL show a language menu of its own in the toolbar of every application page. It SHALL list Deutsch, Français, Italiano and English, each named in its own language, with the current language marked. Choosing a language SHALL switch all texts of the window at once and store the choice through the agent. A failed store SHALL keep the switch for this window and show a message.

#### Scenario: Switch the language
- **GIVEN** a valid local session and the interface shown in English
- **WHEN** the user opens the language menu and chooses Deutsch
- **THEN** the toolbar and the current page show German texts without a reload
- **AND** `PUT /api/settings/language` was sent with `de` and answered 204
- **AND** the menu marks Deutsch as the current language

#### Scenario: Choice survives a restart
- **GIVEN** the user chose Français in the language menu
- **WHEN** the agent is stopped and SIARD Suite is started again with a browser whose preferred language is `en`
- **THEN** the texts are shown in French

#### Scenario: Language names do not depend on the current language
- **GIVEN** the interface is shown in Italian
- **WHEN** the user opens the language menu
- **THEN** the entries read Deutsch, Français, Italiano and English

#### Scenario: Store fails
- **GIVEN** a valid local session, the interface in English and `PUT /api/settings/language` answering 500
- **WHEN** the user chooses Deutsch
- **THEN** the texts switch to German
- **AND** a message in German says that the language could not be saved and applies only until SIARD Suite is closed

#### Scenario: Narrow window
- **GIVEN** an application page in a 360 px wide viewport
- **WHEN** the page is shown
- **THEN** the language menu button and the app menu button are both visible in the toolbar without horizontal page scrolling

#### Scenario: Switch without a session
- **GIVEN** the interface in English and `PUT /api/settings/language` answering 401
- **WHEN** the user chooses Deutsch
- **THEN** the texts switch to German and the session warning is shown in German
- **AND** no launch token appears in the address bar or in any request

#### Scenario: No menu on the rejected launch link page
- **GIVEN** the user opened a launch URL with a rejected token
- **WHEN** `/launch-failed` is shown
- **THEN** the toolbar shows no language menu

## ADDED Requirements

### Requirement: App menu

The local frontend SHALL show an app menu in the toolbar of every application page, after the language menu, as a button named "Menu" in the interface language. It SHALL hold Info, which opens `/about`, and Log file, which opens `/log`. Both SHALL be the app's own links: with unsaved changes on an archive page they ask before leaving, like the home link.

#### Scenario: Open Info and Log file
- **GIVEN** a valid local session on the start page
- **WHEN** the user opens the app menu and chooses Info, then opens it again and chooses Log file
- **THEN** the route becomes `/about`, then `/log`
- **AND** the toolbar shows no separate Info link

#### Scenario: Menu entries in the interface language
- **GIVEN** the interface is shown in German
- **WHEN** the user opens the app menu
- **THEN** its button is named "Menü" and the entries read "Info" and "Logdateien anzeigen"

#### Scenario: Unsaved changes ask before leaving
- **GIVEN** an archive page with a changed database description
- **WHEN** the user chooses Info or Log file in the app menu and then Stay in the dialog that asks
- **THEN** the archive page stays shown with the change

#### Scenario: No app menu on the rejected launch link page
- **GIVEN** the user opened a launch URL with a rejected token
- **WHEN** `/launch-failed` is shown
- **THEN** the toolbar shows no app menu

#### Scenario: Menu without a session
- **GIVEN** a page whose session is no longer valid (every API request would be answered 401)
- **WHEN** the user opens the app menu and chooses Log file
- **THEN** the route becomes `/log`, which shows the session warning and no log lines
- **AND** no launch token appears in the address bar or in any request
