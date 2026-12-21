import { focusManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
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
const selectedRow = (row: number) =>
  document.querySelector(`[role="row"][data-id="${row}"]`);

async function expectSelected(row: number) {
  await advanceUntil(() =>
    expect(selectedRow(row)).toHaveAttribute("aria-selected", "true"),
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
  await expectSelected(749);

  next();
  await expectText("Searching from row 751 ... now at row 10,750 of 16,049");
  fireEvent.click(screen.getByRole("button", { name: S.stop }));
  return api;
}

// spec requirement "Table search shows its progress and can be stopped"
describe("progress, Stop and Continue", () => {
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

    await expectSelected(12000);
    expect(searches.at(-1)?.get("afterRow")).toBe("10749");
  });

  it("goes back with Previous to a match on another page", async () => {
    const { requests } = await stoppedAt10750((query) =>
      Number(query.get("afterRow")) >= 10749
        ? match(12000, [2])
        : budget(query),
    );
    fireEvent.click(screen.getByRole("button", { name: S.continue }));
    await expectSelected(12000);

    fireEvent.click(previousButton());

    await expectSelected(749);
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

    expect(status()).not.toBeInTheDocument();
    expect(selectedRow(749)).toHaveAttribute("aria-selected", "true");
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
    await expectSelected(5);
    await advanceTime(600);

    expect(status()).not.toBeInTheDocument();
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
    await expectSelected(7);
    next();
    next();
    await expectSelected(12);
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

