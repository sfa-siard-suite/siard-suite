import { expect, test } from "@playwright/test";
import { startApp, type App } from "./app";

// The smoke test of the remote app: the built frontend runs under the app's Content Security
// Policy (design D3) and the start page issues the scope cookie (design D1).

let app: App | undefined;

test.afterEach(() => app?.stop());

test("start screen under the CSP, with a scope cookie", async ({ browser }) => {
  app = await startApp();
  // localhost: browsers store Secure (__Host-) cookies on plain http only for localhost
  const origin = `http://localhost:${app.port}`;
  const context = await browser.newContext({ locale: "en-US" });
  const page = await context.newPage();
  const cspViolations: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) {
      cspViolations.push(message.text());
    }
  });

  await page.goto(`${origin}/`);

  await expect(
    page.getByRole("button", { name: "Open SIARD archive" }),
  ).toBeDisabled();
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(await context.cookies(origin)).toContainEqual(
    expect.objectContaining({
      name: "__Host-siard_scope",
      httpOnly: true,
      secure: true,
      sameSite: "Strict",
    }),
  );
  expect(cspViolations).toEqual([]);
  await context.close();
});
