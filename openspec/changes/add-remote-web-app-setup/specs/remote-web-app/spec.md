# Spec Delta

## Purpose

Defines the server-hosted SIARD web app for the Swiss Federal Archives' internal network: how a browser gets its own archive scope without a login, how requests and responses are protected, how the app is deployed and checked for health, and the start screen it shows.

## ADDED Requirements

### Requirement: Anonymous session scope

Every response outside `/q/*` to a request without a valid scope cookie SHALL set a new scope cookie `__Host-siard_scope` with a random value of at least 128 bits, `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/` and neither `Max-Age` nor `Expires`. A request carrying a well-formed cookie SHALL be served in the scope its value names and SHALL NOT get a new cookie. Archives SHALL be isolated per scope as the archive registry defines.

#### Scenario: First request gets a scope cookie
- **GIVEN** a browser without cookies for the app
- **WHEN** it requests `GET /`
- **THEN** the response status is 200
- **AND** it has a `Set-Cookie` header for `__Host-siard_scope` with `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, no `Max-Age` and no `Expires`
- **AND** the cookie value decodes to at least 16 random bytes

#### Scenario: Existing cookie is kept
- **GIVEN** a request carrying a well-formed `__Host-siard_scope` cookie
- **WHEN** it requests `GET /`
- **THEN** the response has no `Set-Cookie` header for `__Host-siard_scope`

#### Scenario: Two browser sessions get different scopes
- **GIVEN** two requests to `GET /` without cookies
- **WHEN** both responses are inspected
- **THEN** the two `__Host-siard_scope` values differ

#### Scenario: Health probes get no scope cookie
- **GIVEN** a request without cookies
- **WHEN** it requests `GET /q/health/live`
- **THEN** the response has no `Set-Cookie` header for `__Host-siard_scope`

#### Scenario: Malformed cookie is replaced
- **GIVEN** a request whose `__Host-siard_scope` cookie is empty, too short or contains characters outside the encoding's alphabet
- **WHEN** it requests `GET /`
- **THEN** the response sets a new well-formed `__Host-siard_scope` cookie

#### Scenario: Archive API without a scope cookie
- **GIVEN** a request without a `__Host-siard_scope` cookie, or with a malformed one
- **WHEN** it requests `GET /api/archives/any-id`
- **THEN** the response status is 401 with content type `application/problem+json`

#### Scenario: Another session cannot reach an archive
- **GIVEN** an archive registered in the scope of session A
- **WHEN** session B requests `GET /api/archives/{id}` with A's archive id
- **THEN** the response status is 404 with content type `application/problem+json`

### Requirement: Requests from other pages are refused

Every `/api/*` request that the browser labels with a `Sec-Fetch-Site` value other than `same-origin` or `none` SHALL be refused with `403` before any resource handles it. Requests without the header SHALL pass this check.

#### Scenario: Request from the app's own page
- **GIVEN** a request with a valid scope cookie and `Sec-Fetch-Site: same-origin`
- **WHEN** it requests `DELETE /api/archives/{id}` for an archive of its scope
- **THEN** the response status is 204

#### Scenario: Request without Fetch Metadata
- **GIVEN** a request with a valid scope cookie and no `Sec-Fetch-Site` header
- **WHEN** it requests `GET /api/archives/unknown-id`
- **THEN** the response status is 404, not 403

#### Scenario: Request from a sibling site is refused
- **GIVEN** a request with a valid scope cookie and `Sec-Fetch-Site: same-site` or `cross-site`
- **WHEN** it requests `DELETE /api/archives/{id}` for an archive of its scope
- **THEN** the response status is 403 with content type `application/problem+json`
- **AND** a later `GET /api/archives/{id}` from the same scope with `Sec-Fetch-Site: same-origin` returns 200

### Requirement: Security headers

Every HTTP response of the app SHALL carry `Content-Security-Policy` with `default-src 'self'`, `script-src 'self'`, `frame-ancestors 'none'`, `base-uri 'none'` and `form-action 'self'`, plus `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` and `Strict-Transport-Security: max-age=31536000`.

#### Scenario: Start page carries the headers
- **WHEN** `GET /` is requested
- **THEN** the response has each of the headers listed in the requirement with the listed values

#### Scenario: Error response carries the headers
- **WHEN** `GET /api/does-not-exist` is requested
- **THEN** the response status is 404
- **AND** the response has each of the listed headers

#### Scenario: Refused request carries the headers
- **WHEN** `GET /api/archives/any-id` is requested without a scope cookie
- **THEN** the response status is 401
- **AND** the response has each of the listed headers

### Requirement: Health and management endpoints

The app SHALL answer `GET /q/health/live` and `GET /q/health/ready` with `200` and status `UP` once started, without a scope cookie. In the production profile, `/q/openapi`, `/q/swagger-ui` and `/q/dev-ui` SHALL NOT be served.

#### Scenario: Health of a started app
- **GIVEN** the packaged app has started
- **WHEN** `GET /q/health/ready` is requested without any cookie
- **THEN** the response status is 200 and the JSON body has `"status": "UP"`

#### Scenario: Development endpoints are not served
- **GIVEN** the packaged app runs in the production profile
- **WHEN** `GET /q/openapi`, `GET /q/swagger-ui` and `GET /q/dev-ui` are requested
- **THEN** each response status is 404

#### Scenario: Health reveals no internals
- **GIVEN** the packaged app has started
- **WHEN** the body of `GET /q/health` is inspected
- **THEN** it contains no filesystem path and no version number

### Requirement: Container deployment

The app SHALL be buildable as a container image that runs as a non-root user, listens on port 8080 on all interfaces and reads its settings, including `siard.archives.*`, from environment variables.

#### Scenario: Container starts and serves the start screen
- **GIVEN** the image built as documented in `siard-web/remote/README.md`
- **WHEN** a container is started with port 8080 published
- **THEN** `GET /q/health/ready` returns 200 within 60 seconds
- **AND** `GET /` returns 200 with content type `text/html`

#### Scenario: Setting through the environment
- **GIVEN** a container started with `SIARD_ARCHIVES_MAX_PER_SCOPE=1`
- **WHEN** a second archive is registered in one scope
- **THEN** registration is refused with status 429

#### Scenario: Invalid setting
- **GIVEN** a container started with `SIARD_ARCHIVES_IDLE_TIMEOUT=abc`
- **WHEN** the container starts
- **THEN** the process exits with a non-zero status and the log names `siard.archives.idle-timeout`

#### Scenario: Container does not run as root
- **GIVEN** a running container of the image
- **WHEN** `id -u` is run inside it
- **THEN** the result is not 0

### Requirement: No server paths exposed

Responses of the app SHALL NOT contain a filesystem path of the server, and the log the app writes SHALL NOT contain the working directory, the temporary directory or the user's home directory of the server process. Lines a container's start script writes before the app starts (such as the image's fixed `/deployments` directory) are not the app's log.

#### Scenario: Error responses contain no path
- **GIVEN** the started app
- **WHEN** `GET /api/does-not-exist`, `GET /api/archives/unknown-id` without a cookie and `GET /no-such-asset.js` are requested
- **THEN** no response body contains the server's working directory, temporary directory or home directory

#### Scenario: Startup log contains no path
- **GIVEN** the packaged app started in the production profile
- **WHEN** the log the app writes up to readiness is inspected
- **THEN** no line contains the working directory, temporary directory or home directory of the process

#### Scenario: Refused requests contain no path
- **GIVEN** the started app
- **WHEN** a request is refused with 401 or 403
- **THEN** the response body contains only the problem details `type`, `title` and `status`, without `detail`

### Requirement: Start screen

The app SHALL serve its frontend at `/` and show a start screen with the action "Open SIARD archive", in the shared theme and in the browser's language (de, fr, it, en; else en). The action SHALL be shown disabled until opening archives is implemented. Client-side routes SHALL survive a reload.

#### Scenario: Start screen is shown
- **GIVEN** a browser with language `de`
- **WHEN** it opens `/`
- **THEN** the page shows a button labelled with the German text for "Open SIARD archive"
- **AND** the button is disabled

#### Scenario: Unknown asset and reload of a client route
- **WHEN** `GET /no-such-asset.js` and `GET /some/client/route` are requested
- **THEN** the first returns 404 and the second returns 200 with the start page's HTML

#### Scenario: Start screen without a session
- **GIVEN** a browser without cookies for the app
- **WHEN** it opens `/`
- **THEN** the start screen is shown without an error message
- **AND** the browser holds a `__Host-siard_scope` cookie afterwards
