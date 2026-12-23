import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, test } from "vitest";
import { i18n } from "@siard-web/shared";
import en from "@siard-web/shared/i18n/en.json";
import { renderAt } from "../test/render";
import { type Routes, stubRoutes } from "../test/routes";
import { FakeEventSource } from "../test/setup";

// Spec local-web-archive-metadata-step

const METADATA = "/archive/metadata/p1";
const formState = { dbmsId: "postgresql", values: { host: "db" }, name: "" };
const routes: Routes = {
  "GET /api/system/info": [200, { appVersion: "2.2", javaVersion: "21" }],
  "DELETE /api/database-previews/p1": [204],
  "GET /api/archives/a1": [200, { dbName: "shop", schemas: [] }],
};

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

function send(state: unknown) {
  act(() =>
    FakeEventSource.find("/api/database-previews/p1/events")!.emit(
      "state",
      state,
    ),
  );
}

test("shows the progress of a preview that is still loading", () => {
  stubRoutes(routes);
  renderAt({ pathname: METADATA, state: formState });
  send({ state: "loading", percent: 40 });
  expect(
    screen.getByRole("progressbar", { name: en.databasePreview.progress }),
  ).toHaveAttribute("aria-valuenow", "40");
});

test.each([
  [401, en.session.missing],
  [404, en.databasePreview.gone],
])("an archive answered %i shows its message", async (status, message) => {
  stubRoutes({ ...routes, "GET /api/archives/a1": [status, { status }] });
  renderAt({ pathname: METADATA, state: formState });
  send({ state: "ready", archiveId: "a1" });
  expect(await screen.findByText(message)).toBeInTheDocument();
});

test("Back returns to the preview without closing it", () => {
  const requests = stubRoutes(routes);
  const { router } = renderAt({ pathname: METADATA, state: formState });
  send({ state: "ready", archiveId: "a1" });

  fireEvent.click(screen.getByRole("button", { name: en.archiveWizard.back }));

  expect(router.state.location.pathname).toBe("/archive/preview/p1");
  expect(router.state.location.state).toEqual(formState);
  expect(requests.some((request) => request.method === "DELETE")).toBe(false);
});

test("a confirmed Cancel closes the preview", async () => {
  const requests = stubRoutes(routes);
  const { router } = renderAt({ pathname: METADATA, state: formState });
  send({ state: "ready", archiveId: "a1" });

  fireEvent.click(screen.getByRole("button", { name: en.button.cancel }));
  fireEvent.click(
    screen.getByRole("button", { name: en.archiveWizard.cancelConfirm }),
  );

  await waitFor(() => expect(router.state.location.pathname).toBe("/"));
  expect(
    requests.filter((request) => request.method === "DELETE"),
  ).toHaveLength(1);
});
