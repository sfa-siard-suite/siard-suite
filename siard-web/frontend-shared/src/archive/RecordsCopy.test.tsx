import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import en from "../i18n/en.json";
import {
  archiveHandler,
  type Handler,
  mockApi,
  renderBrowser,
} from "../test/archive";

// spec requirement "Copying a cell's text" (improve-table-search D13)

const RECORDS = "/schemas/0/tables/0/records";
const TABLE = {
  name: "payment",
  rows: 20,
  columns: ["payment_id", "customer_id", "staff_id", "last_name", "amount"],
};

let writeText: ReturnType<typeof vi.fn<(text: string) => Promise<void>>>;

beforeEach(() => {
  writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
  onTestFinished(() => {
    Reflect.deleteProperty(navigator, "clipboard");
  });
});

const cell = (row: number, column: number) =>
  document.querySelector(
    `[role="row"][data-id="${row}"] [data-field="c${column}"]`,
  ) as HTMLElement;

/** Clicks the cell, which focuses it: the grid notes the cell on mouse down and focuses it on mouse up. */
function click(row: number, column: number) {
  fireEvent.mouseDown(cell(row, column));
  fireEvent.mouseUp(cell(row, column));
  fireEvent.click(cell(row, column));
}

function copy(row: number, column: number) {
  click(row, column);
  fireEvent.keyDown(cell(row, column), {
    key: "c",
    keyCode: 67,
    ctrlKey: true,
  });
}

describe("copying a cell's text", () => {
  it("copies the focused text cell", async () => {
    mockApi(archiveHandler({ tables: [TABLE] }));
    renderBrowser(RECORDS);
    await screen.findAllByText("r19");

    copy(2, 1);

    await waitFor(() => expect(writeText).toHaveBeenCalledWith("r2"));
  });

  it("copies the focused cell, not the match row, while a match is shown", async () => {
    mockApi(
      archiveHandler({
        tables: [TABLE],
        search: () => ({ found: true, row: 7, columns: [3], complete: false }),
      }),
    );
    renderBrowser(RECORDS);
    await screen.findAllByText("r19");
    fireEvent.change(screen.getByLabelText(en.search.table.dialog.search), {
      target: { value: "r7" },
    });
    fireEvent.click(screen.getByRole("button", { name: en.button.next }));
    await waitFor(() =>
      expect(document.querySelector(".search-match")).not.toBeNull(),
    );

    copy(8, 1);

    await waitFor(() => expect(writeText).toHaveBeenCalled());
    expect(writeText.mock.calls).toEqual([["r8"]]);
  });

  it("copies a shortened text with its … and a large object as its size", async () => {
    const long = "x".repeat(4096);
    const base = archiveHandler({
      tables: [{ name: "TSIMPLE", rows: 1, columns: ["CCLOB", "CBLOB"] }],
    });
    const handler: Handler = (path, query) =>
      path.endsWith("/rows")
        ? [
            200,
            {
              total: 1,
              offset: 0,
              rows: [
                {
                  row: 0,
                  cells: [
                    { type: "text", value: long, truncated: true },
                    { type: "lob", length: 2048 },
                  ],
                },
              ],
            },
          ]
        : base(path, query);
    mockApi(handler);
    renderBrowser(RECORDS);
    await screen.findByRole("link", { name: en.archive.lob.download });

    copy(0, 0);
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    copy(0, 1);
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));

    expect(writeText.mock.calls).toEqual([[`${long}…`], ["2048 bytes"]]);
  });

  it("leaves text selected with the mouse to the browser", async () => {
    mockApi(archiveHandler({ tables: [TABLE] }));
    renderBrowser(RECORDS);
    await screen.findAllByText("r19");
    click(2, 1);
    window.getSelection()?.selectAllChildren(cell(2, 1));
    onTestFinished(() => window.getSelection()?.removeAllRanges());

    fireEvent.keyDown(cell(2, 1), { key: "c", keyCode: 67, ctrlKey: true });

    // the grid does not copy itself, so the browser copies the selection
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(writeText).not.toHaveBeenCalled();
  });

  it("shows no rows to copy without a session", async () => {
    const base = archiveHandler({ tables: [TABLE] });
    const requests = mockApi((path, query) =>
      path.endsWith("/rows") ? [401, { status: 401 }] : base(path, query),
    );
    const onUnauthorized = vi.fn();
    renderBrowser(RECORDS, onUnauthorized);

    await waitFor(() => expect(onUnauthorized).toHaveBeenCalled());
    expect(screen.queryAllByText(/^r\d+$/)).toHaveLength(0);
    expect(document.querySelector('[role="row"][data-id]')).toBeNull();
    expect(requests.every((url) => !url.search.includes("token"))).toBe(true);
  });
});
