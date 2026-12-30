import { useMemo, useState } from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { i18n } from "@siard-web/shared";
import en from "@siard-web/shared/i18n/en.json";
import de from "@siard-web/shared/i18n/de.json";
import fr from "@siard-web/shared/i18n/fr.json";
import it from "@siard-web/shared/i18n/it.json";
import { renderAt, respondWith } from "../test/render";
import ArchiveWizardLayout from "./ArchiveWizardLayout";
import { expect, test, vi } from "vitest";
import {
  WizardActionsContext,
  usePrimaryAction,
  useStepExit,
  type PrimaryAction,
} from "./WizardActionsContext";

function DetailsStep() {
  const { pathname, search } = useLocation();
  return (
    <>
      <input aria-label="Host" defaultValue="" />
      <output data-testid="location">{pathname + search}</output>
    </>
  );
}

const onPrimary = vi.fn();
const onSecondary = vi.fn();

/** A step with two actions, both unusable until the box is checked. */
function TwoActionsStep() {
  const [ready, setReady] = useState(false);
  const disabledReason = ready ? undefined : "Not yet";
  usePrimaryAction({
    label: "Main",
    onClick: onPrimary,
    disabled: false,
    disabledReason,
    secondary: { label: "Other", onClick: onSecondary, disabledReason },
  });
  return (
    <input
      type="checkbox"
      aria-label="Ready"
      checked={ready}
      onChange={(event) => setReady(event.target.checked)}
    />
  );
}

function renderWizard(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<h1>Start</h1>} />
        <Route path="archive" element={<ArchiveWizardLayout />}>
          <Route index element={<h1>Picker</h1>} />
          <Route path="connection" element={<DetailsStep />} />
          <Route path="preview/:previewId" element={<h1>Preview</h1>} />
          <Route path="metadata/:previewId" element={<TwoActionsStep />} />
          <Route path="run/:runId" element={<h1>Run</h1>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

test.each([
  ["/archive", 0],
  ["/archive/connection?dbms=postgresql", 1],
  ["/archive/preview/p1", 2],
  ["/archive/metadata/p1", 3],
  ["/archive/run/r1", 4],
] as const)("marks the active and completed steps on %s", (path, active) => {
  renderWizard(path);
  const stepper = screen.getByTestId("archive-stepper");
  const titles = within(stepper).getAllByText(
    /^(Select connection|Connection details|Preview|Metadata|Archiving)$/,
  );
  expect(titles.map((title) => title.textContent)).toEqual([
    en.archiveWizard.selectConnection,
    en.archiveWizard.connectionDetails,
    en.archiveWizard.preview,
    en.archiveWizard.metadata,
    en.archiveWizard.run,
  ]);
  expect(titles[active].closest("[aria-current=step]")).not.toBeNull();
  titles.forEach((title, index) =>
    expect(title.classList.contains("Mui-completed")).toBe(index < active),
  );
  expect(screen.getByTestId("wizard-actions")).toBeInTheDocument();
});

test("picker has only Back and Cancel, and Back returns through the previous step to start", () => {
  renderWizard("/archive/connection?dbms=postgresql");
  fireEvent.click(screen.getByRole("button", { name: en.archiveWizard.back }));
  expect(screen.getByRole("heading", { name: "Picker" })).toBeInTheDocument();
  expect(
    within(screen.getByTestId("wizard-actions"))
      .getAllByRole("button")
      .map((button) => button.textContent),
  ).toEqual([en.archiveWizard.back, en.button.cancel]);
  fireEvent.click(screen.getByRole("button", { name: en.archiveWizard.back }));
  expect(screen.getByRole("heading", { name: "Start" })).toBeInTheDocument();
});

test.each(["/archive", "/archive/connection?dbms=postgresql"])(
  "Cancel confirms leaving %s",
  (path) => {
    renderWizard(path);
    fireEvent.click(screen.getByRole("button", { name: en.button.cancel }));
    const dialog = screen.getByRole("dialog", {
      name: en.archiveWizard.cancelTitle,
    });
    expect(dialog).toHaveTextContent(en.archiveWizard.cancelText);
    fireEvent.click(
      within(dialog).getByRole("button", {
        name: en.archiveWizard.cancelConfirm,
      }),
    );
    expect(screen.getByRole("heading", { name: "Start" })).toBeInTheDocument();
  },
);

test("dismissing Cancel preserves query parameters and entered values", () => {
  renderWizard("/archive/connection?dbms=postgresql");
  fireEvent.change(screen.getByLabelText("Host"), {
    target: { value: "archive.example.org" },
  });
  fireEvent.click(screen.getByRole("button", { name: en.button.cancel }));
  fireEvent.click(screen.getByRole("button", { name: en.button.stay }));
  expect(screen.getByTestId("location")).toHaveTextContent(
    "/archive/connection?dbms=postgresql",
  );
  expect(screen.getByLabelText("Host")).toHaveValue("archive.example.org");
});

test.each([
  ["de", de],
  ["fr", fr],
  ["it", it],
  ["en", en],
] as const)("localizes wizard titles in %s", async (language, messages) => {
  await i18n.changeLanguage(language);
  respondWith(200, []);
  renderAt("/archive");
  const stepper = screen.getByTestId("archive-stepper");
  expect(
    within(stepper).getByText(messages.archiveWizard.selectConnection),
  ).toBeInTheDocument();
  expect(
    within(stepper).getByText(messages.archiveWizard.connectionDetails),
  ).toBeInTheDocument();
  expect(
    within(stepper).getByText(messages.archiveWizard.preview),
  ).toBeInTheDocument();
  expect(
    within(stepper).getByText(messages.archiveWizard.metadata),
  ).toBeInTheDocument();
  expect(
    within(stepper).getByText(messages.archiveWizard.run),
  ).toBeInTheDocument();
  expect(stepper).not.toHaveTextContent("archiveWizard.");
});

test("missing session still shows the indicator, missing-session message and usable Cancel", async () => {
  respondWith(401, { title: "Unauthorized" });
  renderAt("/archive");
  expect(
    (await screen.findAllByText(en.session.missing)).length,
  ).toBeGreaterThan(0);
  const stepper = screen.getByTestId("archive-stepper");
  expect(
    within(stepper).getByText(en.archiveWizard.selectConnection),
  ).toBeInTheDocument();
  expect(
    within(stepper).getByText(en.archiveWizard.connectionDetails),
  ).toBeInTheDocument();
  expect(
    within(stepper).getByText(en.archiveWizard.preview),
  ).toBeInTheDocument();
  expect(
    within(stepper).getByText(en.archiveWizard.metadata),
  ).toBeInTheDocument();
  expect(within(stepper).getByText(en.archiveWizard.run)).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: en.connections.connect }),
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: en.button.cancel }));
  fireEvent.click(
    screen.getByRole("button", { name: en.archiveWizard.cancelConfirm }),
  );
  expect(screen.getByRole("region", { name: "SIARD" })).toBeInTheDocument();
});

test("a secondary action is left of the primary one, and both work", () => {
  onPrimary.mockClear();
  onSecondary.mockClear();
  renderWizard("/archive/metadata/p1");
  fireEvent.click(screen.getByLabelText("Ready"));
  expect(
    within(screen.getByTestId("wizard-actions"))
      .getAllByRole("button")
      .map((button) => button.textContent),
  ).toEqual([en.archiveWizard.back, en.button.cancel, "Other", "Main"]);

  fireEvent.click(screen.getByRole("button", { name: "Other" }));
  expect(onSecondary).toHaveBeenCalledOnce();
  expect(onPrimary).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Main" }));
  expect(onPrimary).toHaveBeenCalledOnce();
});

test.each(["Main", "Other"])(
  "%s with a disabled reason shows it on keyboard focus and does nothing",
  async (name) => {
    onPrimary.mockClear();
    onSecondary.mockClear();
    renderWizard("/archive/metadata/p1");
    const button = screen.getByRole("button", { name });
    expect(button).toHaveAttribute("aria-disabled", "true");

    // the tooltip opens on visible focus only, which follows a key press
    fireEvent.keyDown(document.body, { key: "Tab" });
    act(() => button.focus());
    expect(await screen.findByRole("tooltip")).toHaveTextContent("Not yet");

    fireEvent.click(button);
    expect(onPrimary).not.toHaveBeenCalled();
    expect(onSecondary).not.toHaveBeenCalled();
  },
);

function BusyStep({ disabledReason }: { disabledReason?: string }) {
  usePrimaryAction({
    label: "Main",
    onClick: onPrimary,
    disabled: true,
    disabledReason,
  });
  return null;
}

test.each([
  ["without a reason is disabled", undefined, true],
  ["with a reason stays focusable for its tooltip", "Not yet", false],
])("a busy primary action %s", (_name, disabledReason, disabled) => {
  render(
    <MemoryRouter initialEntries={["/archive"]}>
      <Routes>
        <Route path="archive" element={<ArchiveWizardLayout />}>
          <Route index element={<BusyStep disabledReason={disabledReason} />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  const button = screen.getByRole<HTMLButtonElement>("button", {
    name: "Main",
  });
  expect(button.disabled).toBe(disabled);
});

const onOwnCancel = vi.fn();

function OwnExitStep({
  cancel,
  cancelDisabled,
}: {
  cancel: boolean;
  cancelDisabled: boolean;
}) {
  useStepExit({
    onBack: null,
    onCancel: cancel ? onOwnCancel : null,
    staysOnCancel: true,
    cancelDisabled,
  });
  return <h1>Own exit</h1>;
}

test.each([
  ["with its own Cancel", true, false, [en.button.cancel]],
  ["with a disabled Cancel", true, true, [en.button.cancel]],
  ["without Cancel", false, false, []],
])("a step without Back, %s", (_name, cancel, cancelDisabled, buttons) => {
  onOwnCancel.mockClear();
  render(
    <MemoryRouter initialEntries={["/archive"]}>
      <Routes>
        <Route path="archive" element={<ArchiveWizardLayout />}>
          <Route
            index
            element={
              <OwnExitStep cancel={cancel} cancelDisabled={cancelDisabled} />
            }
          />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
  const shown = within(
    screen.getByTestId("wizard-actions"),
  ).queryAllByRole<HTMLButtonElement>("button");
  expect(shown.map((button) => button.textContent)).toEqual(buttons);
  if (!cancel) {
    return;
  }
  expect(shown[0].disabled).toBe(cancelDisabled);
  if (!cancelDisabled) {
    fireEvent.click(shown[0]);
    fireEvent.click(
      screen.getByRole("button", { name: en.archiveWizard.cancelConfirm }),
    );
    expect(onOwnCancel).toHaveBeenCalledOnce();
    // the page stays
    expect(screen.getByText("Own exit")).toBeInTheDocument();
  }
});

const onClick = vi.fn();

function ActionStep({ disabled }: { disabled: boolean }) {
  usePrimaryAction({ label: "Save", onClick, disabled });
  return null;
}

function ActionHarness({
  show,
  disabled,
}: {
  show: boolean;
  disabled: boolean;
}) {
  const [action, registerPrimaryAction] = useState<PrimaryAction | null>(null);
  const context = useMemo(
    () => ({ registerPrimaryAction, registerExit: () => {} }),
    [],
  );
  return (
    <WizardActionsContext value={context}>
      {show && <ActionStep disabled={disabled} />}
      {action && (
        <button onClick={action.onClick} disabled={action.disabled}>
          {action.label}
        </button>
      )}
    </WizardActionsContext>
  );
}

test("registers a primary action, updates pending state and clears on unmount", () => {
  const view = render(<ActionHarness show disabled={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  expect(onClick).toHaveBeenCalledOnce();
  view.rerender(<ActionHarness show disabled />);
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  view.rerender(<ActionHarness show={false} disabled={false} />);
  expect(
    screen.queryByRole("button", { name: "Save" }),
  ).not.toBeInTheDocument();
});
