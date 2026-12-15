import { StrictMode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import {
  createMemoryRouter,
  type InitialEntry,
  RouterProvider,
} from "react-router";
import { routes } from "../App";

export { respondWith } from "@siard-web/shared/test";

/**
 * Renders the whole app at the given path (or location with router state), as after a navigation or reload. `before` are the history entries
 * before it, for going back; `strict` renders in StrictMode, which mounts every component twice.
 */
export function renderAt(
  path: InitialEntry,
  {
    before = [],
    strict = false,
  }: { before?: InitialEntry[]; strict?: boolean } = {},
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(routes, {
    initialEntries: [...before, path],
    initialIndex: before.length,
  });
  const app = (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
  return { ...render(strict ? <StrictMode>{app}</StrictMode> : app), router };
}

export const systemInfo = {
  appVersion: "2.2.168",
  javaVersion: "21.0.2",
  jdbcDrivers: ["org.postgresql.Driver"],
};
