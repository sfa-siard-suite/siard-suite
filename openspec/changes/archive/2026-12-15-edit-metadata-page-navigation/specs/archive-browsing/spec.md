# Spec Delta

## ADDED Requirements

### Requirement: The file name is the structure tree's title

Above the structure tree, the shared browse views SHALL show the archive file's name from the archive metadata response (`fileName`, without its folder) as the tree's title, and SHALL use it as the accessible name of the tree's navigation region. The tree's top node SHALL stay the database name. A long name SHALL wrap inside the tree's pane. Until the archive response has arrived, or when it failed, no title SHALL be shown.

#### Scenario: Title above the tree
- **GIVEN** an app mounts the browse views for `sample.siard`
- **WHEN** the archive response has arrived
- **THEN** the text `sample.siard` is shown above the structure tree, and the tree's navigation region has the accessible name `sample.siard`
- **AND** the tree's top node is `Sample Database`

#### Scenario: Long file name at 360 px
- **GIVEN** the local app shows a copy of `sample.siard` whose file name has 80 characters, in a window 360 px wide
- **WHEN** the archive page is shown
- **THEN** the whole name is visible, wrapped over several lines, and the page's `scrollWidth` is at most 360 px

#### Scenario: Archive not open
- **GIVEN** an app mounts the browse views for an archive id
- **WHEN** the archive request is answered 404
- **THEN** no tree title is shown, and the views show the message that the archive is not or no longer open

#### Scenario: Title without a session
- **GIVEN** an app mounts the browse views and its session is no longer valid
- **WHEN** the archive request is answered 401
- **THEN** the views report it to the host app through a callback, and neither a tree title nor any other archive data is shown

### Requirement: Another archive starts without the previous archive's errors

When a host app moves the browse views to another archive id without leaving them, for example after Save as, the views SHALL show the new archive and SHALL NOT keep an error message of the previous archive.

#### Scenario: Save as after a load error
- **GIVEN** the browse views for archive `a1` show "The archive content could not be loaded.", because a request of `a1` failed while a save held the archive
- **WHEN** the host app moves them to archive `a2`, the copy written by Save as
- **THEN** the views show `a2`'s content, without the error message

#### Scenario: The new archive is not open
- **GIVEN** the browse views for archive `a1` show "The archive content could not be loaded."
- **WHEN** the host app moves them to archive `a2`, whose archive request is answered 404
- **THEN** the views show the message that the archive is not or no longer open, and neither the load error nor any data of `a1`

#### Scenario: The new archive without a session
- **GIVEN** the browse views for archive `a1` show "The archive content could not be loaded."
- **WHEN** the host app moves them to archive `a2`, whose archive request is answered 401
- **THEN** the views report it to the host app through its callback, and show neither the load error nor any archive data
