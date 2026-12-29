import { expect, test } from "vitest";
import { archiveSteps, resolveArchiveStep } from "./archiveSteps";

test("declares implemented steps in workflow order", () => {
  expect(archiveSteps).toEqual([
    { path: "/archive", titleKey: "archiveWizard.selectConnection" },
    {
      path: "/archive/connection",
      titleKey: "archiveWizard.connectionDetails",
    },
    { path: "/archive/preview", titleKey: "archiveWizard.preview" },
    { path: "/archive/metadata", titleKey: "archiveWizard.metadata" },
    { path: "/archive/run", titleKey: "archiveWizard.run" },
  ]);
});

test.each([
  ["/archive", 0],
  ["/archive/", 0],
  ["/archive/connection", 1],
  ["/archive/connection/", 1],
  ["/archive/connection/details", 1],
  ["/archive/preview/x", 2],
  ["/archive/metadata/x", 3],
  ["/archive/run/x", 4],
  ["/", -1],
  ["/about", -1],
  ["/archives", -1],
])("resolves %s to step %i", (pathname, expected) => {
  expect(resolveArchiveStep(pathname)).toBe(expected);
});
