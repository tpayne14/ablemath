/** The shape of one's folders: what is where, and where something may move. No wording here. */
import type { FolderBody } from "../../../shared/boards";

/** The folders directly in `parentId` (null: not in any), in one space or all. */
export const childrenOf = (folders: readonly FolderBody[], parentId: string | null) =>
  folders.filter((f) => f.parentId === parentId);

/** From the top folder down to `id`; empty when it is null or gone. */
export function pathTo(folders: readonly FolderBody[], id: string | null): FolderBody[] {
  const path: FolderBody[] = [];
  let next = id;
  while (next !== null) {
    const folder = folders.find((f) => f.id === next);
    // The server keeps no rings; this never loops even so.
    if (!folder || path.includes(folder)) break;
    path.unshift(folder);
    next = folder.parentId;
  }
  return path;
}

/** A folder's name with the folders above it, for a list to choose from. */
export const fullName = (folders: readonly FolderBody[], id: string) =>
  pathTo(folders, id)
    .map((f) => f.name)
    .join(" / ");

/**
 * Where a folder (or a board: `moving` null) of this space may move: any folder of the space that isn't itself or
 * inside it.
 */
export function destinations(folders: readonly FolderBody[], organizationId: string, moving: string | null) {
  return folders
    .filter((f) => f.organizationId === organizationId)
    .filter((f) => moving === null || !pathTo(folders, f.id).some((above) => above.id === moving))
    .map((f) => ({ id: f.id, name: fullName(folders, f.id) }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** The folder a board shows in: its own, or none if that one isn't known here. */
export const folderOfBoard = (folders: readonly FolderBody[], folderId: string | null | undefined) =>
  folderId && folders.some((f) => f.id === folderId) ? folderId : null;
