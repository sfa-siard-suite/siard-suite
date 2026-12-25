import { createContext, useContext } from "react";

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
