import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { i18n } from "@siard-web/shared";
import { renderAt } from "../test/render";

describe("StartView", () => {
  it("shows the disabled open action in the browser's language", async () => {
    await i18n.changeLanguage("de");
    renderAt("/");

    expect(
      screen.getByRole("button", { name: "SIARD-Archiv öffnen" }),
    ).toBeDisabled();
  });
});
