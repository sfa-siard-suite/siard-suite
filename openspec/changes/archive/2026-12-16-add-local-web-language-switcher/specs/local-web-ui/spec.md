# Spec Delta

## MODIFIED Requirements

### Requirement: Interface language

On every start the frontend SHALL display its texts in the language stored by the agent. If no language is stored, or the stored language cannot be read, it SHALL use the browser's preferred language if it is one of de, fr, it, en, and English otherwise. The frontend SHALL show no application text before it knows which language to use. `/launch-failed` has no session and SHALL use the browser's language without asking the agent.

#### Scenario: Supported browser language
- **GIVEN** no language is stored and the browser's preferred language is `fr-CH`
- **WHEN** the frontend loads
- **THEN** the About view's description text is shown in French

#### Scenario: Unsupported browser language
- **GIVEN** no language is stored and the browser's preferred language is `es`
- **WHEN** the frontend loads
- **THEN** the texts are shown in English

#### Scenario: Malformed language value
- **GIVEN** no language is stored and the browser reports an empty or malformed language tag
- **WHEN** the frontend loads
- **THEN** the texts are shown in English and no script error is logged to the console

#### Scenario: Stored language wins over the browser language
- **GIVEN** the stored language is `it` and the browser's preferred language is `de-CH`
- **WHEN** the frontend loads
- **THEN** the About view's description text is shown in Italian
- **AND** no German application text was shown before it

#### Scenario: Stored language cannot be read
- **GIVEN** the browser's preferred language is `fr-CH` and `GET /api/settings` answers 500
- **WHEN** the frontend loads
- **THEN** the texts are shown in French

#### Scenario: Start without a session
- **GIVEN** the browser's preferred language is `fr-CH` and `GET /api/settings` answers 401
- **WHEN** the frontend loads `/about`
- **THEN** the page shows the session warning in French and no version number
- **AND** no launch token appears in the address bar or in any request

## ADDED Requirements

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
- **THEN** the language menu button and Info are both visible in the toolbar without horizontal page scrolling

#### Scenario: Switch without a session
- **GIVEN** the interface in English and `PUT /api/settings/language` answering 401
- **WHEN** the user chooses Deutsch
- **THEN** the texts switch to German and the session warning is shown in German
- **AND** no launch token appears in the address bar or in any request

#### Scenario: No menu on the rejected launch link page
- **GIVEN** the user opened a launch URL with a rejected token
- **WHEN** `/launch-failed` is shown
- **THEN** the toolbar shows no language menu

### Requirement: Stored interface language

The agent SHALL store one interface language (de, fr, it or en) in its application database, so it survives restarts. `GET /api/settings` SHALL return it as `language`, or `null` if none is stored. `PUT /api/settings/language` with `{"language": "<code>"}` SHALL replace it and answer 204. Any other value SHALL be rejected with 400 and SHALL NOT change the stored language.

#### Scenario: Nothing stored yet
- **GIVEN** a valid local session and a new application database
- **WHEN** `GET /api/settings` is requested
- **THEN** the response status is 200 with `language` `null`

#### Scenario: Store and read the language
- **GIVEN** a valid local session
- **WHEN** the client sends `PUT /api/settings/language` with `{"language": "fr"}`, then `{"language": "it"}`
- **THEN** both answers are 204
- **AND** `GET /api/settings` answers 200 with `language` `it`

#### Scenario: Language survives a restart
- **GIVEN** the packaged agent with `language` `de` stored
- **WHEN** the agent exits and is started again on the same application database
- **THEN** `GET /api/settings` with the new session answers 200 with `language` `de`

#### Scenario: Invalid language rejected
- **GIVEN** a valid local session and `language` `de` stored
- **WHEN** the client sends `PUT /api/settings/language` with `{"language": "es"}`, `{"language": "DE"}`, `{"language": ""}`, `{"language": null}` and a body that is not JSON
- **THEN** each answer is 400 with content type `application/problem+json`
- **AND** `GET /api/settings` answers 200 with `language` `de`

#### Scenario: Settings require a session
- **GIVEN** a request without a valid session cookie and `language` `de` stored
- **WHEN** it requests `GET /api/settings` and sends `PUT /api/settings/language` with `{"language": "fr"}`
- **THEN** both answers are 401 and the first contains no `language`
- **AND** `GET /api/settings` with a valid session answers 200 with `language` `de`
