import { createContext, useContext } from "react";

/** The database fields that must not be empty (design D3; the backend's MetadataEdits.MANDATORY). */
export const MANDATORY: readonly string[] = [
  "dbName",
  "dataOwner",
  "dataOriginTimespan",
];

/** Whether the field must not be empty: a mandatory field of the database (path ""). */
export function isMandatory(path: string, field: string): boolean {
  return path === "" && MANDATORY.includes(field);
}

/**
 * Where an editable field is: the object's API path below the archive (design D3, "" for the database), its field,
 * and for the list of a lost archive's changes the names leading to it and the field's label.
 */
export interface EditTarget {
  path: string;
  field: string;
  /** The names of the object and its parents as the tree shows them, e.g. ["SampleSchema", "TSIMPLE"]. */
  location: string[];
}

/** One changed field: the value it was loaded with and the user's value (design D2). */
export interface Change extends EditTarget {
  label: string;
  loaded: string;
  value: string;
  /** The archive's revision when the field was first changed: the one its loaded value came from. */
  revision: string;
}

/** What the editable views read and write. */
export interface DraftState {
  /** Whether fields are editable: the host enabled editing and the archive's format is editable. */
  editable: boolean;
  changes: Change[];
  get: (path: string, field: string) => Change | undefined;
  /** Sets the value; a value equal to the loaded one removes the change ("changed back"). */
  set: (
    target: EditTarget,
    label: string,
    loaded: string,
    value: string,
  ) => void;
  /** The browser's mount point, ending in "/", to tell tree nodes apart from pages. */
  mountPath: string;
}

export const DraftContext = createContext<DraftState>({
  editable: false,
  changes: [],
  get: () => undefined,
  set: () => {},
  mountPath: "/",
});

export function useDraft() {
  return useContext(DraftContext);
}

export const keyOf = (path: string, field: string) => `${path}#${field}`;

/**
 * Whether the tree node linking to `to` has a changed field on its page or below it: a change's path is the node's
 * page path or lies below it (the database node holds all changes).
 */
export function useNodeChanged(to: string): boolean {
  const { changes, mountPath } = useDraft();
  if (changes.length === 0) {
    return false;
  }
  const node = to.startsWith(mountPath) ? to.slice(mountPath.length) : "";
  if (node === "") {
    return true;
  }
  return changes.some((change) => {
    const page = change.path.replace(/^\//, "");
    return page === node || page.startsWith(`${node}/`);
  });
}
