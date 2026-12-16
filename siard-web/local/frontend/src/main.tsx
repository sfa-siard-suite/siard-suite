import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { routes } from "./App";
import { ApiError } from "./api/client";
import "@siard-web/shared";
import { applyStoredLanguage, followInterfaceLanguage } from "./storedLanguage";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // retry network failures only: an HTTP error such as 401 will not go away by retrying
      retry: (failureCount, error) =>
        !(error instanceof ApiError) && failureCount < 3,
    },
  },
});

followInterfaceLanguage();
// nothing is shown until the language is known, so no text appears in the wrong language first
await applyStoredLanguage(window.location.pathname);

const router = createBrowserRouter(routes);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
