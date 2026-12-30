import { createContext, useCallback, useContext, useLayoutEffect } from "react";
import type { components } from "../api/schema";

type ArchiveRun = components["schemas"]["ArchiveRun"];

/** What the user can enter on the metadata page. */
export type MetadataValues = {
  description: string;
  dataOwner: string;
  dataOriginTimespan: string;
  archiver: string;
  archiverContact: string;
  /** Where large objects go: a chosen folder, or null for one next to the archive file. */
  lobFolder: string | null;
  viewsAsTables: boolean;
};

/** Only the values that differ from those the page started with. */
export type MetadataDraft = Partial<MetadataValues>;

export type OwnedDraft = { previewId: string; draft: MetadataDraft };

/**
 * The metadata page's entered values, held by the wizard layout: they outlive the step but not the
 * wizard, and are written to no storage (add-archive-metadata-step design D3).
 */
export const MetadataDraftContext = createContext<{
  owned: OwnedDraft | null;
  setOwned: (update: (current: OwnedDraft | null) => OwnedDraft | null) => void;
} | null>(null);

const EMPTY: MetadataDraft = {};

/** The draft of this preview; a draft of another preview is ignored and replaced on a change. */
export function useMetadataDraft(previewId: string) {
  const context = useContext(MetadataDraftContext);
  if (!context) {
    throw new Error("the metadata draft requires a wizard layout");
  }
  const { owned, setOwned } = context;

  /** Keeps a changed value; `undefined` means it is back to what the page started with. */
  const change = <K extends keyof MetadataValues>(
    key: K,
    value: MetadataValues[K] | undefined,
  ) =>
    setOwned((current) => {
      const draft: MetadataDraft =
        current?.previewId === previewId ? { ...current.draft } : {};
      if (value === undefined) {
        delete draft[key];
      } else {
        draft[key] = value;
      }
      return { previewId, draft };
    });

  return {
    draft: owned?.previewId === previewId ? owned.draft : EMPTY,
    change,
  };
}

/** The values a run was started with, as a draft. */
function draftOf({
  metadata,
  storeLobsExternally,
  lobParentFolder,
  viewsAsTables,
}: ArchiveRun): MetadataDraft {
  return {
    dataOwner: metadata.dataOwner,
    dataOriginTimespan: metadata.dataOriginTimespan,
    // the agent sends null for a value that was not entered
    ...(metadata.description != null && { description: metadata.description }),
    ...(metadata.archiver != null && { archiver: metadata.archiver }),
    ...(metadata.archiverContact != null && {
      archiverContact: metadata.archiverContact,
    }),
    ...(storeLobsExternally && { lobFolder: lobParentFolder ?? null }),
    ...(viewsAsTables && { viewsAsTables }),
  };
}

/**
 * Makes the run's entered values (what the run was started with) the draft of its preview, for the way back to the metadata page: the draft is lost
 * when the wizard is left or the page reloaded. An existing draft of this preview is kept, because it may be newer.
 * After a successful full run it is cleared (add-archive-run design D9).
 *
 * Only looking at the run keeps a draft of another preview, so that it is still there when the user goes back to it.
 *
 * @returns to be called before going to the run's metadata page: replaces a draft of another preview too
 */
export function useDraftOfRun(run: ArchiveRun | undefined) {
  const context = useContext(MetadataDraftContext);
  if (!context) {
    throw new Error("the metadata draft requires a wizard layout");
  }
  const { setOwned } = context;
  // before a step that shows the draft is painted
  useLayoutEffect(() => {
    if (!run) {
      return;
    }
    const finished = run.kind === "full" && run.state.state === "done";
    setOwned((current) => {
      const own = current?.previewId === run.previewId;
      if (finished) {
        return own ? null : current;
      }
      return current ?? { previewId: run.previewId, draft: draftOf(run) };
    });
  }, [run, setOwned]);

  return useCallback(() => {
    if (run) {
      setOwned((current) =>
        current?.previewId === run.previewId
          ? current
          : { previewId: run.previewId, draft: draftOf(run) },
      );
    }
  }, [run, setOwned]);
}
