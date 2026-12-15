# SIARD Suite remote web app

The server-hosted SIARD Suite web app for the Swiss Federal Archives' internal network. For now it
shows its start screen; opening and browsing archives follow in later changes.

- **`backend/`**: Quarkus on `backend-core` (archive registry and `/api/archives/**`), without
  `siard-cmd` or JDBC drivers (`verifyRemoteBoundary`). It serves the frontend and the API.
- **`frontend/`**: React + MUI with the shared theme and i18n of `frontend-shared`, packed into a
  jar under `META-INF/resources`.
- **Session**: no login yet. Each browser session gets its own archive scope through the random
  cookie `__Host-siard_scope` (`Secure`, `HttpOnly`, `SameSite=Lax`, ends with the browser
  session; not set on `/q/*`). `/api/*` requests that the browser labels as coming from another page
  (`Sec-Fetch-Site` other than `same-origin`/`none`) answer `403`.
- **`openapi.yaml`**: the committed API description; `openApiCheck` (part of `check`) fails when it
  drifts, `./gradlew :siard-web:remote:backend:openApiUpdate` refreshes it.

The decisions behind this are in
[`../../openspec/changes/add-remote-web-app-setup/design.md`](../../openspec/changes/add-remote-web-app-setup/design.md).

## Development

    just web-remote-dev

starts the backend in dev mode (`./gradlew :siard-web:remote:backend:quarkusDev`, port `8081`) and
Vite (`npm run dev` in `frontend/`, port `5174`, proxying `/api` and `/q` to `8081`), and opens
`http://localhost:5174/` once both answer. Ctrl+C stops both. The ports differ from the local
app's (`8080`/`5173`), so `just web-dev` can run at the same time.

The scope cookie is `Secure`. Chrome and Firefox store such cookies on plain `http://localhost`;
Safari may not, so use Chrome or Firefox for development. In dev mode Vite serves the start page,
so the browser gets the cookie with the first proxied `/api` response, not with the page load.

Checks and the browser smoke test:

    ./gradlew :siard-web:remote:check
    ./gradlew :siard-web:remote:e2eTest

## Building and running the image

    ./gradlew :siard-web:remote:backend:quarkusBuild
    docker build -f siard-web/remote/backend/src/main/docker/Dockerfile.jvm -t siard-web-remote siard-web/remote/backend
    docker run --rm -p 8080:8080 siard-web-remote

The image (`registry.access.redhat.com/ubi9/openjdk-21-runtime`) runs as a non-root user and
listens on port `8080` on all interfaces. It runs on OpenShift/Kubernetes and on a VM with Docker
or Podman. Health endpoints for probes, answered without a cookie and setting none:

- liveness: `GET /q/health/live`
- readiness: `GET /q/health/ready`

`/q/openapi`, Swagger UI and the Dev UI are not served.

## Requirements for operation

- **TLS in front of the app.** The app speaks plain HTTP; a reverse proxy or ingress must terminate
  TLS. Browsers do not store the `Secure` scope cookie over plain HTTP (except on `localhost`), so
  without TLS every archive request answers `401`.
- **One instance only.** Open archives live in the memory of the process; a restart closes them
  all, and requests to a second instance would not find them. Do not scale beyond one replica.

## Configuration

Every setting can be given as an environment variable: upper case, `.` and `-` become `_`. An
invalid value stops the app at startup with a message naming the setting.

| Setting | Environment variable | Default | Meaning |
|---|---|---|---|
| `siard.archives.max-per-scope` | `SIARD_ARCHIVES_MAX_PER_SCOPE` | `5` | open archives per browser session; more answer `429` |
| `siard.archives.max-total` | `SIARD_ARCHIVES_MAX_TOTAL` | `50` | open archives in total; more answer `429` |
| `siard.archives.idle-timeout` | `SIARD_ARCHIVES_IDLE_TIMEOUT` | `PT30M` | an archive unused this long is closed (ISO-8601 duration) |
| `siard.archives.lock-timeout` | `SIARD_ARCHIVES_LOCK_TIMEOUT` | `PT30S` | how long a request waits for a busy archive before `503` |
| `siard.archives.search.max-rows` | `SIARD_ARCHIVES_SEARCH_MAX_ROWS` | `20000` | rows one search request scans at most |
| `siard.archives.search.max-time` | `SIARD_ARCHIVES_SEARCH_MAX_TIME` | `PT5S` | time one search request scans at most |
| `quarkus.http.host` | `QUARKUS_HTTP_HOST` | `0.0.0.0` | interface to listen on |
| `quarkus.http.port` | `QUARKUS_HTTP_PORT` | `8080` | port to listen on (dev mode: `8081`) |

Fixed in `backend/src/main/resources/application.properties`, not meant to be changed in
operation: the security headers (`quarkus.http.header.*`: Content-Security-Policy,
X-Content-Type-Options, Referrer-Policy, Strict-Transport-Security), the OpenAPI build settings
(`quarkus.smallrye-openapi.*`, incl. `enabled=false` in production) and `quarkus.http.test-port`.
