import { i18n } from "@siard-web/shared";
import { fetchClient } from "./api/client";

/**
 * Switches to the language stored by the agent (design D3). Without a stored language, or when it
 * cannot be read, the browser language that `@siard-web/shared` started with stays.
 * `/launch-failed` has no session, so the agent is not asked there.
 */
export async function applyStoredLanguage(path: string) {
  if (path === "/launch-failed") {
    return;
  }
  try {
    const { data } = await fetchClient.GET("/api/settings");
    if (data?.language) {
      await i18n.changeLanguage(data.language);
    }
  } catch {
    // no session, store failure or agent gone: the browser language stays
  }
}

/** Keeps `<html lang>` on the interface language, for screen readers and spell checking (design D5). */
export function followInterfaceLanguage() {
  document.documentElement.lang = i18n.language;
  i18n.on("languageChanged", (language) => {
    document.documentElement.lang = language;
  });
}
