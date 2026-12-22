# local-web-log-file Specification

## Purpose

Lets users of the local SIARD Suite web app find and share the agent's log: each run writes its own log file, old runs' files are cleaned up, and the app shows the current file's end with ways to download it or show it in the file browser.

## Requirements

### Requirement: Log file per run

The agent SHALL write its log to `siard-suite-local-<yyyy-MM-dd'T'HH-mm-ss>-<process id>.log` in the folder `logs` of its application-data folder, named after its start time and process id. Each running agent SHALL write only its own file. When a file passes 10 MB it SHALL be moved to the same name with `.1` and a new file SHALL start; an older `.1` of the same run SHALL be replaced. The `logs` folder SHALL be readable only by the user where POSIX permissions apply.

#### Scenario: Started agent writes its file
- **GIVEN** the packaged agent with an empty log folder
- **WHEN** it has started and logged its launch line on the console
- **THEN** the log folder holds exactly one file whose name matches `siard-suite-local-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-<pid>\.log` with the agent's process id
- **AND** the file contains the line in which Quarkus reports the port it listens on

#### Scenario: Two instances write two files
- **GIVEN** two packaged agents started on the same log folder
- **WHEN** both have started
- **THEN** the log folder holds two log files, each named with its own agent's process id

#### Scenario: Size cap
- **GIVEN** the size cap set to 10 kB for the test and an agent that has logged 25 kB
- **WHEN** the log folder is listed
- **THEN** it holds the run's `.log` file and one `.log.1` file and no `.log.2`
- **AND** neither file is larger than the cap plus one log line

#### Scenario: Folder readable only by the user
- **GIVEN** a POSIX system and an application-data folder that does not exist yet
- **WHEN** the agent starts
- **THEN** the application-data folder and its `logs` folder have the permissions `rwx------`

#### Scenario: Log content requires a session
- **GIVEN** a running agent with a log file
- **WHEN** `GET /api/log` and `GET /api/log/file` are requested without a valid session cookie
- **THEN** both answer 401 and neither body contains a line of the log file

### Requirement: No launch token in the log file

The launch URL with its token SHALL be shown on the console only. The log file SHALL NOT contain the launch token.

#### Scenario: Token only on the console
- **GIVEN** the packaged agent started with its browser disabled
- **WHEN** it has logged its launch URL on the console
- **THEN** the log file does not contain the token of that URL
- **AND** `GET /api/log` with a valid session answers 200 with no line containing the token

#### Scenario: Token not in the downloaded file
- **GIVEN** a running agent that issued a launch URL
- **WHEN** the log file is downloaded with `GET /api/log/file`
- **THEN** the body does not contain `token=`

#### Scenario: Reading the log needs a session
- **GIVEN** a running agent
- **WHEN** `GET /api/log` is requested without a valid session cookie
- **THEN** the answer is 401 and the body contains no launch URL

### Requirement: Old log files are removed

At startup the agent SHALL keep the log files of the 20 newest runs, its own run included, and delete the files of all older runs, a run's `.1` file with it. The newest runs SHALL be those with the latest start time in their names. Files in the `logs` folder whose names do not have the log file form SHALL be left alone. A file that cannot be deleted SHALL NOT stop the start.

#### Scenario: Older runs are deleted
- **GIVEN** a log folder with log files of 25 earlier runs, one of them with a `.1` file
- **WHEN** the agent starts
- **THEN** the folder holds the files of the 19 newest earlier runs and of the new run
- **AND** the files of the 6 oldest runs are gone, including the `.1` file if it belonged to one of them

#### Scenario: Other files stay
- **GIVEN** a log folder with `notes.txt`, a folder `old` and log files of 30 earlier runs
- **WHEN** the agent starts
- **THEN** `notes.txt` and `old` are still there

#### Scenario: Undeletable file
- **GIVEN** a log folder with 25 earlier runs and the oldest one's file cannot be deleted
- **WHEN** the agent starts
- **THEN** the agent starts and answers `GET /q/health` with 200
- **AND** the other old runs' files are deleted

#### Scenario: Cleanup is not reachable from the API
- **GIVEN** a running agent
- **WHEN** a request without a valid session cookie sends `DELETE /api/log` or `POST /api/log`
- **THEN** the answer is 401 and no file in the log folder is deleted

### Requirement: Read the current log

`GET /api/log` SHALL return the current run's log file name (`fileName`), its absolute path (`path`) and its last 100 lines (`lines`, oldest first), and whether the file has more lines than those (`truncated`). `GET /api/log/file` SHALL return the whole current file as an attachment named like the file. Both SHALL only ever read the current run's file; no request can name another file. If the file is missing, both SHALL answer 404.

#### Scenario: Last 100 lines
- **GIVEN** a valid local session and a current log file of 250 lines
- **WHEN** `GET /api/log` is requested
- **THEN** the response status is 200 with `lines` holding the lines 151 to 250 in file order
- **AND** `fileName` is the file's name and `path` its absolute path
- **AND** `truncated` is true

#### Scenario: Short file
- **GIVEN** a valid local session and a current log file of 12 lines
- **WHEN** `GET /api/log` is requested
- **THEN** the response status is 200 with all 12 lines and `truncated` false

#### Scenario: Exactly 100 lines
- **GIVEN** a valid local session and a current log file of exactly 100 lines
- **WHEN** `GET /api/log` is requested
- **THEN** the response status is 200 with all 100 lines and `truncated` false

#### Scenario: Download the whole file
- **GIVEN** a valid local session and a current log file
- **WHEN** `GET /api/log/file` is requested
- **THEN** the response status is 200, the body equals the file's content, and `Content-Disposition` is `attachment` with the file's name

#### Scenario: File deleted meanwhile
- **GIVEN** a valid local session and the current log file deleted by the user
- **WHEN** `GET /api/log` and `GET /api/log/file` are requested
- **THEN** both answer 404 with content type `application/problem+json`

#### Scenario: No other file can be read
- **GIVEN** a valid local session
- **WHEN** `GET /api/log/file?path=/etc/passwd`, `GET /api/log/../system/info` and `GET /api/log/file/..%2F..%2Fsiard-suite.db` are requested
- **THEN** none of the answers contains content of a file other than the current log file

#### Scenario: Reading requires a session
- **GIVEN** a request without a valid session cookie
- **WHEN** it requests `GET /api/log` and `GET /api/log/file`
- **THEN** both answer 401 with content type `application/problem+json` and no log line

### Requirement: Log page

The local frontend SHALL show, at `/log`, the current run's log file name and its last 100 lines in a monospaced box that scrolls within itself, with the time the lines were read, Refresh (reads the lines again and updates that time), Download (fetches the whole current file and saves it only if the answer is OK) and Show in file browser (the current file selected in the system file manager). When the file has more lines than those shown (`truncated`), a note SHALL say that only the last 100 lines are shown and that Download has the whole file. A failed Show in file browser SHALL show a message and keep the lines; without a session that message SHALL be the session warning.

#### Scenario: Lines and actions
- **GIVEN** a valid local session and a current log file of 250 lines
- **WHEN** the user opens `/log`
- **THEN** the page shows the file name and the lines 151 to 250
- **AND** a note says that only the last 100 lines are shown
- **AND** it offers Refresh, Download and Show in file browser

#### Scenario: Whole file shown
- **GIVEN** a valid local session and a current log file of exactly 100 lines
- **WHEN** the user opens `/log`
- **THEN** the page shows all 100 lines and no note about the last 100 lines

#### Scenario: Refresh shows new lines
- **GIVEN** the log page is shown and the agent has logged a new line since
- **WHEN** the user chooses Refresh
- **THEN** the new line is shown as the last line without a reload of the page

#### Scenario: Download
- **GIVEN** the log page is shown
- **WHEN** the user chooses Download
- **THEN** the page fetches `GET /api/log/file` and the browser saves it under the log file's name

#### Scenario: Download fails
- **GIVEN** the log page is shown and `GET /api/log/file` answers 401, 404 or 500
- **WHEN** the user chooses Download
- **THEN** nothing is saved, the lines stay shown and the page shows the session warning (401), a message that the log file no longer exists (404) or a message that it could not be downloaded (other errors)

#### Scenario: Time of the last read
- **GIVEN** the log page shows the lines read at 09:00:00
- **WHEN** the user chooses Refresh at 09:00:05
- **THEN** the page shows 09:00:05 as the time the lines were read

#### Scenario: Show in file browser
- **GIVEN** the log page is shown
- **WHEN** the user chooses Show in file browser
- **THEN** `POST /api/files/reveal` is sent with the current log file's path

#### Scenario: File browser cannot be opened
- **GIVEN** the log page is shown and `POST /api/files/reveal` answers 503
- **WHEN** the user chooses Show in file browser
- **THEN** a message says the file browser could not be opened and the lines stay shown

#### Scenario: File browser without a session
- **GIVEN** the log page is shown and `POST /api/files/reveal` answers 401
- **WHEN** the user chooses Show in file browser
- **THEN** the page shows the session warning, not the file browser message, and the lines stay shown

#### Scenario: Log cannot be read
- **GIVEN** a valid local session and `GET /api/log` answering 404 or 500
- **WHEN** the user opens `/log`
- **THEN** a message says the log file could not be read, and no lines are shown

#### Scenario: Narrow window
- **GIVEN** the log page with lines longer than 360 px in a 360 px wide viewport
- **WHEN** the page is shown
- **THEN** the page scroll width is no greater than the viewport width and the long lines scroll within the box
- **AND** Refresh, Download and Show in file browser are visible

#### Scenario: Page without a session
- **GIVEN** `GET /api/log` answering 401
- **WHEN** the user opens `/log`
- **THEN** the page shows the session warning and no log lines
- **AND** no launch token appears in the address bar or in any request
