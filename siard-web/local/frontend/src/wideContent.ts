import { createContext, useContext, useLayoutEffect } from "react";

/** Set by the app layout: whether the page content uses the whole window width. */
export const WideContentContext = createContext<(wide: boolean) => void>(
  () => {},
);

/**
 * The page content uses the whole window width while the calling component is shown, like the
 * archive browser in the wizard's preview step; its loading and messages keep the usual width.
 */
export function useWideContent() {
  const setWide = useContext(WideContentContext);
  // before paint, so the narrow frame never flashes around the browser
  useLayoutEffect(() => {
    setWide(true);
    return () => setWide(false);
  }, [setWide]);
}
