import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import {
  createMemoryRouter,
  type InitialEntry,
  RouterProvider,
} from "react-router";
import { routes } from "../App";

export { respondWith } from "@siard-web/shared/test";

/** Renders the whole app at the given path (or location with router state), as after a navigation or reload. */
export function renderAt(path: InitialEntry) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  return render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

export const systemInfo = {
  appVersion: "2.2.168",
  javaVersion: "21.0.2",
  jdbcDrivers: ["org.postgresql.Driver"],
};
