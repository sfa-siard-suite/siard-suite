import { focusManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { useLocation } from "react-router";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import en from "../i18n/en.json";
import { advanceTime } from "../test";
import { archiveHandler, mockApi, renderBrowser } from "../test/archive";

const S = en.archive.search;
const PAYMENT = {
  name: "payment",
  rows: 16049,
  columns: ["payment_id", "customer_id", "staff_id", "last_name", "amount"],
};
const RECORDS = "/schemas/0/tables/0/records";

// The searches' delays run on a fake clock that the tests move on; it also follows real time, so the rendering,
// React Query and waitFor work as usual.
// The search's waits move the fake clock in 100 ms steps and the grid redraws at each step: a test takes up to
// 2 s alone, and passed vitest's 5 s limit while the full check loaded the machine.
vi.setConfig({ testTimeout: 15_000 });

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Moves the fake clock on in 100 ms steps until `check` passes, for at most 10 s of fake time. */
async function advanceUntil(check: () => void) {
  for (let ms = 0; ; ms += 100) {
    try {
      check();
      return;
    } catch (error) {
      if (ms >= 10_000) {
        throw error;
      }
    }
    await advanceTime(100);
  }
}

const expectText = (text: string | RegExp) =>
  advanceUntil(() => expect(screen.getByText(text)).toBeInTheDocument());

/** A search answer: a match in `row` with its matching `columns`. */
const match = (row: number, columns: number[]) => ({
  found: true,
  row,
  columns,
  complete: false,
});

/** A search answer: the budget ended before the row after `afterRow` + 5000. */
const budget = (query: URLSearchParams) => ({
  found: false,
  columns: [],
  complete: false,
  nextRow: Number(query.get("afterRow")) + 1 + 5000,
});

type Answer = (query: URLSearchParams) => unknown;

/**
 * Mocks the payment table, and any further tables given; search requests are answered by `answer`, or fail with
 * `fail.status` once set.
 */
function paymentApi(answer: Answer, more: (typeof PAYMENT)[] = []) {
  const searches: URLSearchParams[] = [];
  const fail = { status: 0 };
  const base = archiveHandler({ tables: [PAYMENT, ...more] });
  const requests = mockApi(async (path, query, sent) => {
    if (fail.status && (path.endsWith("/search") || path.endsWith("/rows"))) {
      return [fail.status, { status: fail.status }];
    }
    if (path.endsWith("/search")) {
      searches.push(query);
      return [200, await answer(query)];
    }
    return base(path, query, sent);
  });
  return { searches, requests, fail };
}

async function search(term: string) {
  fireEvent.change(screen.getByLabelText(en.search.table.dialog.search), {
    target: { value: term },
  });
  fireEvent.click(screen.getByRole("button", { name: en.button.next }));
}

const next = () =>
  fireEvent.click(screen.getByRole("button", { name: en.button.next }));
const previousButton = () =>
  screen.getByRole("button", { name: en.button.previous });
const status = () => screen.queryByTestId("search-status");
const announcement = () => screen.getByTestId("search-announcement");
const rowElement = (row: number) =>
  document.querySelector(`[role="row"][data-id="${row}"]`);

const markedCells = () => document.querySelectorAll(".search-match");

/** Waits until the cell of `row` and `column` is the one marked cell, in the highlighted row. */
async function expectMarked(row: number, column: number) {
  await advanceUntil(() => {
    const cells = markedCells();
    expect(cells).toHaveLength(1);
    expect(cells[0]).toHaveAttribute("data-field", `c${column}`);
    expect(cells[0].closest('[role="row"]')).toHaveAttribute(
      "data-id",
      String(row),
    );
  });
  expect(rowElement(row)).toHaveClass("search-match-row");
}

async function expectHighlighted(row: number) {
  await advanceUntil(() =>
    expect(rowElement(row)).toHaveClass("search-match-row"),
  );
}

/**
 * Finds row 749, then searches on with answers after 0.4 s that each end their budget, and stops once the
 * line shows row 10,750 (spec scenario "Progress and stop").
 */
async function stoppedAt10750(after: Answer = budget) {
  const api = paymentApi(async (query) => {
    if (query.get("afterRow") === "-1") {
      return match(749, [1]);
    }
    await delay(400);
    return after(query);
  });
  renderBrowser(RECORDS);
  await screen.findAllByText("r99");
  await search("zzz");
  await expectHighlighted(749);

  next();
  await expectText("Searching from row 751 ... now at row 10,750 of 16,049");
  fireEvent.click(screen.getByRole("button", { name: S.stop }));
  return api;
}

// spec requirement "Table search shows its progress and can be stopped"
describe("progress, Stop and Continue", () => {
  it.each([
    [
      "before the first answer",
      // every request answers after 2 s
      () => true,
      "Searching from row 501 ... now at row 501 of 16,049",
      "Stopped at row 501, before any rows were searched.",
      "Stopped at row 501, before any rows were searched.",
    ],
    [
      "before the first answer after continuing from the beginning",
      // the rows from 501 to the end answer at once without a match; the wrapped request after 2 s
      (query: URLSearchParams) => query.has("untilRow"),
      "Continued from the beginning ... now at row 1 of 16,049",
      "Stopped at row 1: no match from row 501.",
      "Stopped at row 1",
    ],
  ])(
    "never shows a row before the start when stopped %s",
    async (_when, slow, searching, stopped, announced) => {
      paymentApi(async (query) => {
        if (!slow(query)) {
          return { found: false, columns: [], complete: true };
        }
        await delay(2000);
        return budget(query);
      });
      renderBrowser(`${RECORDS}?page=6`);
      await screen.findAllByText("r599");

      await search("zzz");
      await expectText(searching);
      fireEvent.click(screen.getByRole("button", { name: S.stop }));

      expect(status()).toHaveTextContent(stopped);
      expect(announcement()).toHaveTextContent(announced);
    },
  );

  it("shows the progress and stops", async () => {
    const { searches } = await stoppedAt10750();

    expect(status()).toHaveTextContent(
      "Stopped at row 10,750: no match from row 751.",
    );
    expect(screen.getByRole("button", { name: S.continue })).toBeEnabled();
    const dismiss = screen.getByRole("button", { name: S.dismiss });
    fireEvent.mouseOver(dismiss);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(S.dismiss);
    expect(screen.getByRole("button", { name: en.button.next })).toBeEnabled();
    const sent = searches.length;
    // the request in flight when Stop was clicked answers about 0.4 s later; its answer must be ignored
    await advanceTime(600);
    expect(searches).toHaveLength(sent);
    expect(status()).toHaveTextContent("Stopped at row 10,750");
  });

  it("resumes where it stopped with Continue", async () => {
    const { searches } = await stoppedAt10750();

    fireEvent.click(screen.getByRole("button", { name: S.continue }));

    await waitFor(() => expect(searches.at(-1)?.get("afterRow")).toBe("10749"));
  });

  it("resumes where it stopped with Next on the starting page", async () => {
    const { searches } = await stoppedAt10750();

    next();

    await waitFor(() => expect(searches.at(-1)?.get("afterRow")).toBe("10749"));
  });

  it("keeps the stopped search while paging", async () => {
    const { searches } = await stoppedAt10750((query) =>
      Number(query.get("afterRow")) >= 10749
        ? match(12000, [2])
        : budget(query),
    );

    fireEvent.click(screen.getByRole("button", { name: /next page/i }));
    await screen.findAllByText("r899");
    expect(status()).toHaveTextContent("Stopped at row 10,750");
    fireEvent.click(screen.getByRole("button", { name: S.continue }));

    await expectHighlighted(12000);
    expect(searches.at(-1)?.get("afterRow")).toBe("10749");
  });

  it("goes back with Previous to a match on another page", async () => {
    const { requests } = await stoppedAt10750((query) =>
      Number(query.get("afterRow")) >= 10749
        ? match(12000, [2])
        : budget(query),
    );
    fireEvent.click(screen.getByRole("button", { name: S.continue }));
    await expectHighlighted(12000);

    fireEvent.click(previousButton());

    await expectHighlighted(749);
    const page = requests
      .filter((url) => url.pathname.endsWith("/rows"))
      .at(-1);
    expect(page?.searchParams.get("offset")).toBe("700");
  });

  it("drops the stopped search with Next on another page", async () => {
    const { searches } = await stoppedAt10750();

    fireEvent.click(screen.getByRole("button", { name: /next page/i }));
    await screen.findAllByText("r899");
    next();

    await waitFor(() => expect(searches.at(-1)?.get("afterRow")).toBe("799"));
    await waitFor(() =>
      expect(screen.queryByText(/^Stopped at row/)).not.toBeInTheDocument(),
    );
    expect(previousButton()).toHaveAttribute("aria-disabled", "true");
  });

  it("closes the stopped line and keeps the match", async () => {
    await stoppedAt10750();

    fireEvent.click(screen.getByRole("button", { name: S.dismiss }));

    // the line shows the current match again
    expect(status()).toHaveTextContent("Match in row 750, column customer_id");
    expect(screen.queryByRole("button", { name: S.continue })).toBeNull();
    expect(rowElement(749)).toHaveClass("search-match-row");
    expect(previousButton()).toHaveAttribute("aria-disabled", "true");
  });

  it("shows no progress for a quick search", async () => {
    paymentApi(async () => {
      await delay(100);
      return match(5, [1]);
    });
    renderBrowser(RECORDS);
    await screen.findAllByText("r99");

    await search("r5");
    await expectHighlighted(5);
    await advanceTime(600);

    expect(status()).toHaveTextContent("Match in row 6, column customer_id");
    expect(status()).not.toHaveTextContent(/Searching/);
    expect(announcement()).not.toHaveTextContent(S.announce.searching);
  });

  it("shows that the archive is no longer open when it is closed during a search", async () => {
    const { fail } = paymentApi(async (query) => {
      await delay(400);
      return budget(query);
    });
    renderBrowser(RECORDS);
    await screen.findAllByText("r99");
    await search("zzz");
    await expectText(/^Searching from row 1/);

    fail.status = 404;

    await expectText(/not or no longer open/);
    expect(status()).not.toBeInTheDocument();
    expect(screen.queryAllByText(/^r\d+$/)).toHaveLength(0);
  });

  it("keeps the stopped search when the window regains focus", async () => {
    // the focus state is global; later tests need the browser's again
    onTestFinished(() => focusManager.setFocused(undefined));
    const { requests } = await stoppedAt10750();
    const loads = () =>
      requests.filter((url) => url.pathname.endsWith("/rows")).length;
    const before = loads();

    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });

    await waitFor(() => expect(loads()).toBeGreaterThan(before));
    expect(status()).toHaveTextContent("Stopped at row 10,750");
    await expectMarked(749, 1);
    expect(previousButton()).toHaveAttribute("aria-disabled", "true");
  });

  it("ends with a lost session", async () => {
    const { fail, requests } = paymentApi(async (query) => {
      await delay(400);
      return budget(query);
    });
    const onUnauthorized = vi.fn();
    renderBrowser(RECORDS, onUnauthorized);
    await screen.findAllByText("r99");
    await search("zzz");
    await expectText(/^Searching from row 1/);

    fail.status = 401;

    await advanceUntil(() => expect(onUnauthorized).toHaveBeenCalled());
    expect(screen.queryAllByText(/^r\d+$/)).toHaveLength(0);
    expect(status()).not.toBeInTheDocument();
    expect(screen.queryByText(S.announce.searching)).not.toBeInTheDocument();
    expect(requests.every((url) => !url.search.includes("token"))).toBe(true);
  });
});

// spec requirement "Table search shows the match" (the scroll is checked by the e2e test, as jsdom has no layout)
describe("showing the match", () => {
  it("marks the matching cells of a row on the page already shown", async () => {
    const { searches, requests } = paymentApi(() => match(7, [3, 4]));
    renderBrowser(RECORDS);
    await screen.findAllByText("r99");

    await search("WILSON");
    await expectMarked(7, 3);
    next();
    await expectMarked(7, 4);

    expect(searches).toHaveLength(1);
    const offsets = requests
      .filter((url) => url.pathname.endsWith("/rows"))
      .map((url) => url.searchParams.get("offset"));
    expect(new Set(offsets)).toEqual(new Set(["0"]));
  });

  it("navigates only for a match on another page", async () => {
    paymentApi((query) =>
      query.get("afterRow") === "-1" ? match(7, [3, 4]) : match(749, [1]),
    );
    const locations = new Set<string>();
    function LocationProbe() {
      const { key, search } = useLocation();
      locations.add(`${key}${search}`);
      return null;
    }
    renderBrowser(RECORDS, undefined, {
      renderActions: () => <LocationProbe />,
    });
    await screen.findAllByText("r99");

    await search("WILSON");
    await expectMarked(7, 3);
    next();
    await expectMarked(7, 4);
    fireEvent.click(previousButton());
    await expectMarked(7, 3);
    expect(locations.size).toBe(1);

    next();
    await expectMarked(7, 4);
    next();
    await expectMarked(749, 1);
    expect(locations.size).toBe(2);
  });

  it("marks no cell when the search is answered 401", async () => {
    const { fail, requests } = paymentApi(() => match(7, [3]));
    const onUnauthorized = vi.fn();
    renderBrowser(RECORDS, onUnauthorized);
    await screen.findAllByText("r99");
    fail.status = 401;

    await search("x");

    await advanceUntil(() => expect(onUnauthorized).toHaveBeenCalled());
    expect(markedCells()).toHaveLength(0);
    expect(screen.queryAllByText(/^r\d+$/)).toHaveLength(0);
    expect(requests.every((url) => !url.search.includes("token"))).toBe(true);
  });
});

// spec requirement "Previous revisits matches found with Next"
describe("Previous", () => {
  /** Next visits row 7 (columns 3 and 4) and then row 12. */
  async function visitTwoRows() {
    const api = paymentApi((query) =>
      query.get("afterRow") === "-1" ? match(7, [3, 4]) : match(12, [1]),
    );
    renderBrowser(RECORDS);
    await screen.findAllByText("r99");
    await search("x");
    await expectHighlighted(7);
    next();
    next();
    await expectHighlighted(12);
    return api;
  }

  it("is disabled with an explanation when there is nothing to go back to", async () => {
    const { searches } = paymentApi(() => match(7, [3]));
    renderBrowser(RECORDS);
    await screen.findAllByText("r99");

    const button = previousButton();
    expect(button).toHaveAttribute("aria-disabled", "true");
    fireEvent.mouseOver(button);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      S.previousDisabled,
    );
    fireEvent.click(button);
    fireEvent.keyDown(screen.getByLabelText(en.search.table.dialog.search), {
      key: "Enter",
      shiftKey: true,
    });
    expect(searches).toHaveLength(0);
  });

  it("explains itself when it can go back", async () => {
    await visitTwoRows();

    const button = previousButton();
    expect(button).not.toHaveAttribute("aria-disabled");
    fireEvent.mouseOver(button);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(S.previous);
  });

  it("goes back with the button and with Shift+Enter, without requests", async () => {
    const { searches } = await visitTwoRows();
    const sent = searches.length;

    fireEvent.click(previousButton());
    await expectHighlighted(7);
    expect(announcement()).toHaveTextContent("Match in row 8, column amount");
    fireEvent.keyDown(screen.getByLabelText(en.search.table.dialog.search), {
      key: "Enter",
      shiftKey: true,
    });
    await waitFor(() =>
      expect(announcement()).toHaveTextContent(
        "Match in row 8, column last_name",
      ),
    );

    expect(searches).toHaveLength(sent);
    expect(previousButton()).toHaveAttribute("aria-disabled", "true");
  });

  it("keeps no history after a lost session", async () => {
    const { fail, requests } = paymentApi((query) =>
      query.get("afterRow") === "-1" ? match(7, [3]) : match(12, [1]),
    );
    const onUnauthorized = vi.fn();
    renderBrowser(RECORDS, onUnauthorized);
    await screen.findAllByText("r99");
    await search("x");
    await expectHighlighted(7);
    next();
    await expectHighlighted(12);
    fail.status = 401;

    next();

    await advanceUntil(() => expect(onUnauthorized).toHaveBeenCalled());
    expect(screen.queryAllByText(/^r\d+$/)).toHaveLength(0);
    expect(markedCells()).toHaveLength(0);
    expect(status()).not.toBeInTheDocument();
    // the views show the session state without the search, so nothing remains to go back to
    expect(
      screen.queryByRole("button", { name: en.button.previous }),
    ).toBeNull();
    expect(requests.every((url) => !url.search.includes("token"))).toBe(true);
  });
});

// spec requirement "Where the table search starts and when it starts over"
describe("starting over", () => {
  it.each([
    [
      "the term",
      () =>
        fireEvent.change(screen.getByLabelText(en.search.table.dialog.search), {
          target: { value: "y" },
        }),
    ],
    [
      "the match-case option",
      () => fireEvent.click(screen.getByLabelText(S.matchCase)),
    ],
  ])("starts over when %s changes", async (_what, change) => {
    const { searches } = paymentApi((query) =>
      query.get("afterRow") === "-1" ? match(7, [1]) : match(12, [1]),
    );
    renderBrowser(RECORDS);
    await screen.findAllByText("r99");
    await search("x");
    await expectHighlighted(7);
    next();
    await expectHighlighted(12);
    expect(previousButton()).not.toHaveAttribute("aria-disabled");

    change();

    await waitFor(() =>
      expect(rowElement(12)).not.toHaveClass("search-match-row"),
    );
    expect(status()).not.toBeInTheDocument();
    expect(previousButton()).toHaveAttribute("aria-disabled", "true");

    // from the page shown, not after the match in row 12
    next();
    await waitFor(() => expect(searches.at(-1)?.get("afterRow")).toBe("-1"));
  });

  it("starts over in another table", async () => {
    const { searches, requests } = paymentApi(
      () => match(7, [1]),
      [{ name: "rental", rows: 4, columns: ["rental_id", "rental_date"] }],
    );
    renderBrowser(RECORDS);
    await screen.findAllByText("r99");
    await search("x");
    await expectHighlighted(7);

    fireEvent.click(
      await screen.findByRole("button", {
        name: en.archive.structure.toggle.replace("{{name}}", "rental"),
      }),
    );
    fireEvent.click(await screen.findByRole("link", { name: "Records (4)" }));
    await screen.findAllByText("r3");

    expect(screen.getByLabelText(en.search.table.dialog.search)).toHaveValue(
      "",
    );
    expect(previousButton()).toHaveAttribute("aria-disabled", "true");
    await search("x");
    await waitFor(() => expect(searches).toHaveLength(2));
    expect(searches[1].get("afterRow")).toBe("-1");
    expect(
      requests.filter((url) => url.pathname.endsWith("/search")).at(-1)
        ?.pathname,
    ).toContain("/tables/1/");
  });

  it("starts over after showing another table and coming back", async () => {
    paymentApi(
      (query) =>
        query.get("afterRow") === "-1" ? match(5, [1]) : match(7, [1]),
      [{ name: "rental", rows: 4, columns: ["rental_id", "rental_date"] }],
    );
    renderBrowser(RECORDS);
    await screen.findAllByText("r99");
    await search("x");
    await expectMarked(5, 1);
    next();
    await expectMarked(7, 1);

    fireEvent.click(
      await screen.findByRole("button", {
        name: en.archive.structure.toggle.replace("{{name}}", "rental"),
      }),
    );
    fireEvent.click(await screen.findByRole("link", { name: "Records (4)" }));
    await screen.findAllByText("r3");
    fireEvent.click(
      await screen.findByRole("link", { name: "Records (16049)" }),
    );
    await screen.findAllByText("r99");

    expect(markedCells()).toHaveLength(0);
    expect(status()).not.toBeInTheDocument();
    expect(previousButton()).toHaveAttribute("aria-disabled", "true");
  });

  it("starts over after a reload", async () => {
    paymentApi((query) =>
      query.get("afterRow") === "-1" ? match(5, [1]) : match(7, [1]),
    );
    const { unmount } = renderBrowser(RECORDS);
    await screen.findAllByText("r99");
    await search("x");
    await expectMarked(5, 1);
    next();
    await expectMarked(7, 1);

    unmount();
    renderBrowser(RECORDS);
    await screen.findAllByText("r99");

    expect(markedCells()).toHaveLength(0);
    expect(status()).not.toBeInTheDocument();
    expect(previousButton()).toHaveAttribute("aria-disabled", "true");
  });

  it("keeps the search while paging alone", async () => {
    const { searches } = paymentApi((query) =>
      query.get("afterRow") === "-1" ? match(5, [1]) : match(7, [2]),
    );
    renderBrowser(RECORDS);
    await screen.findAllByText("r99");
    await search("x");
    await expectMarked(5, 1);
    next();
    await expectMarked(7, 2);
    const sent = searches.length;

    for (const [button, row] of [
      [/next page/i, "r199"],
      [/next page/i, "r299"],
      [/previous page/i, "r199"],
      [/previous page/i, "r99"],
    ] as const) {
      fireEvent.click(screen.getByRole("button", { name: button }));
      await screen.findAllByText(row);
    }

    await expectMarked(7, 2);
    fireEvent.click(previousButton());
    await expectMarked(5, 1);
    expect(searches).toHaveLength(sent);
  });
});

// spec requirement "Table search continues from the beginning"
describe("continuing from the beginning", () => {
  it("says that the match was found after continuing from the beginning", async () => {
    const { searches } = paymentApi((query) => {
      if (query.get("afterRow") === "-1" && !query.get("untilRow")) {
        return match(749, [1]);
      }
      if (query.get("untilRow")) {
        return match(20, [1]);
      }
      return { found: false, columns: [], complete: true };
    });
    renderBrowser(RECORDS);
    await screen.findAllByText("r99");
    await search("x");
    await expectHighlighted(749);

    next();

    await expectHighlighted(20);
    const text =
      "Match in row 21, column customer_id, found after continuing from the beginning";
    expect(status()).toHaveTextContent(text);
    // announced as shown, also when the wrapped part was too quick to show its progress
    expect(announcement()).toHaveTextContent(text);
    expect(searches.at(-1)?.get("untilRow")).toBe("749");
  });

  it("ends with no other match", async () => {
    paymentApi((query) =>
      query.get("afterRow") === "-1" && !query.get("untilRow")
        ? match(749, [1])
        : { found: false, columns: [], complete: true },
    );
    renderBrowser(RECORDS);
    await screen.findAllByText("r99");
    await search("x");
    await expectHighlighted(749);

    next();

    await waitFor(() => expect(status()).toHaveTextContent(S.noOther));
    expect(announcement()).toHaveTextContent(S.noOther);
  });

  it("searches the rows before the page shown and ends with no match", async () => {
    const { searches } = paymentApi(() => ({
      found: false,
      columns: [],
      complete: true,
    }));
    renderBrowser(`${RECORDS}?page=3`);
    await screen.findAllByText("r299");

    await search("x");

    await waitFor(() => expect(status()).toHaveTextContent(S.none));
    expect(announcement()).toHaveTextContent(S.none);
    expect(
      searches.map((query) => [query.get("afterRow"), query.get("untilRow")]),
    ).toEqual([
      ["199", null],
      ["-1", "200"],
    ]);
  });

  it("ends with a lost session after continuing from the beginning", async () => {
    const api = paymentApi(() => {
      // the rows from page 2 to the end answer without a match; the search from row 0 is then answered 401
      api.fail.status = 401;
      return { found: false, columns: [], complete: true };
    });
    const onUnauthorized = vi.fn();
    renderBrowser(`${RECORDS}?page=2`, onUnauthorized);
    await screen.findAllByText("r199");

    await search("x");

    await advanceUntil(() => expect(onUnauthorized).toHaveBeenCalled());
    // the search from row 0 up to the start was the one answered 401
    expect(
      api.requests
        .filter((url) => url.pathname.endsWith("/search"))
        .map((url) => url.searchParams.get("untilRow")),
    ).toEqual([null, "100"]);
    expect(screen.queryAllByText(/^r\d+$/)).toHaveLength(0);
    expect(status()).not.toBeInTheDocument();
    expect(screen.queryByTestId("search-announcement")).toBeNull();
    expect(api.requests.every((url) => !url.search.includes("token"))).toBe(
      true,
    );
  });
});

// spec requirement "Table search is announced to screen readers"
describe("announcements", () => {
  it("announces the search once, not its progress", async () => {
    paymentApi(async (query) => {
      await delay(400);
      return budget(query);
    });
    renderBrowser(RECORDS);
    await screen.findAllByText("r99");
    const texts: string[] = [];
    const observer = new MutationObserver(() =>
      texts.push(announcement().textContent ?? ""),
    );
    observer.observe(announcement(), {
      childList: true,
      characterData: true,
      subtree: true,
    });

    await search("zzz");
    await expectText(/now at row 15,000 of 16,049/);
    observer.disconnect();
    fireEvent.click(screen.getByRole("button", { name: S.stop }));

    expect(texts.filter((text, i) => text !== texts[i - 1])).toEqual([
      S.announce.searching,
    ]);
  });
});
