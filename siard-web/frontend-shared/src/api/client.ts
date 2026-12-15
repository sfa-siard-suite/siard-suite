import createFetchClient from "openapi-fetch";
import createClient from "openapi-react-query";

/** The problem details of an error response (RFC 9457), as far as the views use them. */
export interface Problem {
  type?: string;
  detail?: string;
  /** Why a save failed (design D15 of edit-archive-metadata). */
  cause?: string;
}

/** A non-2xx response, with its problem details when the body has them. */
export class ApiError extends Error {
  readonly status: number;
  readonly problem: Problem;

  constructor(status: number, problem: Problem = {}) {
    super(`HTTP ${status}`);
    this.name = "ApiError";
    this.status = status;
    this.problem = problem;
  }
}

async function problemOf(response: Response): Promise<Problem> {
  try {
    const body: unknown = await response.clone().json();
    return body !== null && typeof body === "object" ? (body as Problem) : {};
  } catch {
    return {};
  }
}

/**
 * Whether a query error is an HTTP 401: the session is gone. Query errors are typed from the
 * documented error responses (none so far), so they are checked as unknown here.
 */
export function isUnauthorized(error: unknown): boolean {
  return error instanceof ApiError && error.status === 401;
}

/**
 * The typed API client of an app, for the `paths` generated from that app's OpenAPI description
 * (design R7): `fetchClient` for plain calls and `$api` for TanStack Query hooks, e.g.
 * `$api.useQuery("get", "/api/system/info")`. Every non-2xx response becomes an ApiError, so views
 * can tell 401 apart from other failures.
 */
export function createApiClient<Paths extends object>() {
  const fetchClient = createFetchClient<Paths>({
    // same origin as the page; absolute so it also works outside a browser (tests)
    baseUrl: globalThis.location?.origin ?? "",
    // looked up per call, so tests can replace the global fetch
    fetch: (request) => globalThis.fetch(request),
  });
  fetchClient.use({
    async onResponse({ response }) {
      if (!response.ok) {
        throw new ApiError(response.status, await problemOf(response));
      }
    },
  });
  return { fetchClient, $api: createClient(fetchClient) };
}
