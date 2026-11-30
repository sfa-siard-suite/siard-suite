import { fireEvent, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { i18n } from "@siard-web/shared";
import de from "@siard-web/shared/i18n/de.json";
import en from "@siard-web/shared/i18n/en.json";
import fr from "@siard-web/shared/i18n/fr.json";
import it from "@siard-web/shared/i18n/it.json";
import { renderAt, respondWith } from "../test/render";
import { stubRoutes } from "../test/routes";

const plain = (value: string) => value.replace(/<\/?strong>/g, "");

test.each([
  { language: "en", resource: en },
  { language: "de", resource: de },
  { language: "fr", resource: fr },
  { language: "it", resource: it },
])(
  "$language shows the complete translated overview",
  async ({ language, resource }) => {
    await i18n.changeLanguage(language);
    renderAt("/");
    const text = resource.startPage;
    for (const action of ["archive", "open", "upload", "export"] as const) {
      expect(
        screen.getByRole("button", { name: text[action] }),
      ).toHaveAttribute("type", "button");
    }
    expect(
      screen.getByRole("heading", { level: 1, name: resource.welcome.text }),
    ).toBeInTheDocument();
    const overview = screen.getByRole("region", { name: "SIARD" });
    for (const description of [
      text.archiveDescription,
      text.openDescription,
      text.destinationDescription,
    ]) {
      expect(overview).toHaveTextContent(plain(description));
    }
    expect(overview.querySelectorAll("strong")).toHaveLength(4);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  },
);

// Open left this loop for its own tests below (design D8)
test("query text is ignored and pointer and keyboard activation are inert", async () => {
  await i18n.changeLanguage("en");
  renderAt("/?title=%3Cscript%3Ealert(1)%3C%2Fscript%3E");
  const overview = screen.getByRole("region", { name: "SIARD" });
  const before = overview.innerHTML;
  expect(overview).not.toHaveTextContent("alert(1)");
  expect(overview.querySelector("script")).toBeNull();
  for (const name of [en.startPage.upload, en.startPage.export]) {
    const button = screen.getByRole("button", { name });
    fireEvent.click(button);
    for (const key of ["Enter", " "]) {
      fireEvent.keyDown(button, { key });
      fireEvent.keyUp(button, { key });
    }
  }
  expect(overview.innerHTML).toBe(before);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: /SIARD Suite 2/ }),
  ).not.toBeInTheDocument();
});

test("without a session, Upload and Export stay inert and send no request", async () => {
  await i18n.changeLanguage("en");
  const fetchMock = respondWith(401, { status: 401 });
  renderAt("/");
  const before = fetchMock.mock.calls.length;

  for (const name of [en.startPage.upload, en.startPage.export]) {
    const button = screen.getByRole("button", { name });
    fireEvent.click(button);
    for (const key of ["Enter", " "]) {
      fireEvent.keyDown(button, { key });
      fireEvent.keyUp(button, { key });
    }
  }

  expect(fetchMock.mock.calls.length).toBe(before);
  expect(screen.getByRole("region", { name: "SIARD" })).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

test("archive button navigates to the connection picker", async () => {
  await i18n.changeLanguage("en");
  // both picker queries answer with empty data
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async () =>
        new Response("[]", {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    ),
  );
  renderAt("/");

  const archive = screen.getByRole("button", { name: en.startPage.archive });
  expect(archive).toHaveAttribute("type", "button");
  fireEvent.click(archive);

  expect(
    await screen.findByRole("heading", { name: en.archive.title }),
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("region", { name: "SIARD" }),
  ).not.toBeInTheDocument();
});

test("archive activation adds no launch token or query to the route or requests", async () => {
  await i18n.changeLanguage("en");
  const fetchMock = vi.fn(
    async () =>
      new Response("[]", {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
  );
  vi.stubGlobal("fetch", fetchMock);
  renderAt("/");

  fireEvent.click(screen.getByRole("button", { name: en.startPage.archive }));
  await screen.findByRole("heading", { name: en.archive.title });

  expect(window.location.search).toBe("");
  expect(fetchMock).toHaveBeenCalled();
  for (const [input, init] of fetchMock.mock.calls as unknown as [
    RequestInfo | URL,
    RequestInit | undefined,
  ][]) {
    const request =
      input instanceof Request ? input : new Request(String(input), init);
    const url = new URL(request.url);
    expect(url.search).toBe("");
    expect(url.href).not.toMatch(/token/i);
    expect(request.method).toBe("GET");
  }
});

// Spec requirement "Open workflow entry point" of local-web-start-page; the chooser tests are in OpenView.test.tsx

test("Open is a native button, so Enter and Space activate it like a click", async () => {
  await i18n.changeLanguage("en");
  renderAt("/");

  // jsdom does not turn Enter or Space into a click; browsers do for a native button
  const open = screen.getByRole("button", { name: en.startPage.open });
  expect(open.tagName).toBe("BUTTON");
  expect(open).toHaveAttribute("type", "button");
  expect(open).not.toHaveAttribute("tabindex", "-1");
  expect(open).toBeEnabled();
});

// keyboard activation is covered by the native-button test above: browsers turn Enter and Space into this click
test("activating Open navigates to /open without starting the chooser", async () => {
  await i18n.changeLanguage("en");
  const requests = stubRoutes({ "GET /api/recent-files": [200, []] });
  renderAt("/");

  fireEvent.click(screen.getByRole("button", { name: en.startPage.open }));

  expect(
    await screen.findByRole("heading", { name: en.open.title }),
  ).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(
    requests.some((request) => request.url.pathname.startsWith("/api/files")),
  ).toBe(false);
});

test("the home link on /open returns to the start page without opening anything", async () => {
  await i18n.changeLanguage("en");
  const requests = stubRoutes({ "GET /api/recent-files": [200, []] });
  renderAt("/");
  fireEvent.click(screen.getByRole("button", { name: en.startPage.open }));
  await screen.findByRole("heading", { name: en.open.title });

  fireEvent.click(screen.getByRole("link", { name: "SIARD Suite" }));

  expect(
    await screen.findByRole("region", { name: "SIARD" }),
  ).toBeInTheDocument();
  expect(requests.some((request) => request.method === "POST")).toBe(false);
});

test("Open without a session leads to /open, which shows the session warning", async () => {
  await i18n.changeLanguage("en");
  const requests = stubRoutes({
    "GET /api/recent-files": [401, { status: 401 }],
  });
  renderAt("/");

  fireEvent.click(screen.getByRole("button", { name: en.startPage.open }));

  expect(await screen.findByText(en.session.missing)).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { name: en.open.title }),
  ).toBeInTheDocument();
  expect(window.location.search).toBe("");
  for (const request of requests) {
    expect(request.url.href).not.toMatch(/token/i);
    expect(request.body).not.toMatch(/token/i);
  }
});

test("a direct visit to /open shows the open page with header and Info navigation", async () => {
  await i18n.changeLanguage("en");
  stubRoutes({ "GET /api/recent-files": [200, []] });
  renderAt("/open");

  expect(
    screen.getByRole("heading", { level: 1, name: en.open.title }),
  ).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "SIARD Suite" })).toBeInTheDocument();
  expect(
    screen.getByRole("link", { name: en.menu.item.info }),
  ).toBeInTheDocument();
});
