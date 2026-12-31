/**
 * Folders for My boards (docs/tiers-plan.md): one's own, nobody else's, within one space. Making, changing and filling
 * them takes a license on that space (a teacher's own, the trial, a school's or a district's); reading and deleting
 * don't. Deleting a folder moves what is in it up to where the folder was.
 */
import {
  FOLDERS_MAX,
  parseBoardFolder,
  parseFolderChange,
  parseNewFolder,
  type FolderBody,
  type FolderList,
} from "../../../shared/boards";
import { ApiError, json, type Route, type RouteContext } from "../app";
import { requireAccess, requireUser } from "../http";
import { newId } from "../ids";
import { requireLicense } from "../licenses";
import { findBoard } from "./boards";

const SELECT = "SELECT id, organization_id AS organizationId, parent_id AS parentId, name, version FROM board_folders";

/** One's own folder, in a space one belongs to now; any other is "no such thing". */
async function own(db: D1Database, userId: string, folderId: string): Promise<FolderBody> {
  const folder = await db
    .prepare(
      `${SELECT} WHERE id = ?1 AND owner_id = ?2 AND organization_id IN
         (SELECT organization_id FROM organization_members WHERE user_id = ?2 AND removed_at IS NULL)`,
    )
    .bind(folderId, userId)
    .first<FolderBody>();
  if (!folder) throw new ApiError("not_found");
  return folder;
}

const inPath = async (context: RouteContext) => {
  const userId = await requireUser(context);
  return { userId, folder: await own(context.env.DB, userId, context.params.folderId!) };
};

export const folderRoutes: readonly Route[] = [
  {
    method: "GET",
    path: "/api/folders",
    async handler(context) {
      const userId = await requireUser(context);
      const { results } = await context.env.DB.prepare(
        `${SELECT} WHERE owner_id = ?1 AND organization_id IN
           (SELECT organization_id FROM organization_members WHERE user_id = ?1 AND removed_at IS NULL)
         ORDER BY name COLLATE NOCASE, id LIMIT 1000`,
      )
        .bind(userId)
        .all<FolderBody>();
      return json({ folders: results } satisfies FolderList);
    },
  },
  {
    method: "POST",
    path: "/api/folders",
    async handler(context) {
      const userId = await requireUser(context);
      const { organizationId, parentId, name } = parseNewFolder(context.body);
      // As for a board: a member of the space, with its license.
      await requireAccess(context, { action: "board.create", organizationId });
      const { env, now } = context;
      if (parentId !== null && (await own(env.DB, userId, parentId)).organizationId !== organizationId)
        throw new ApiError("not_found");
      const id = newId();
      const made = await env.DB.prepare(
        `INSERT INTO board_folders (id, organization_id, owner_id, parent_id, name, created_at)
         SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE (SELECT COUNT(*) FROM board_folders WHERE owner_id = ?3) < ?7`,
      )
        .bind(id, organizationId, userId, parentId, name, now, FOLDERS_MAX)
        .run();
      if (made.meta.changes === 0) throw new ApiError("limit");
      return json(await own(env.DB, userId, id), 201);
    },
  },
  {
    method: "PATCH",
    path: "/api/folders/:folderId",
    async handler(context) {
      const change = parseFolderChange(context.body);
      const { userId, folder } = await inPath(context);
      const db = context.env.DB;
      await requireLicense(db, { organizationId: folder.organizationId }, context.now);
      const parentId = change.parentId === undefined ? folder.parentId : change.parentId;
      if (parentId !== null && (await own(db, userId, parentId)).organizationId !== folder.organizationId)
        throw new ApiError("not_found");
      // Never into itself or anything inside it: checked in the statement itself, so two moves at once can't make a ring.
      const saved = await db
        .prepare(
          `WITH RECURSIVE above (id) AS (SELECT ?3 UNION SELECT f.parent_id FROM board_folders f
             JOIN above ON f.id = above.id)
           UPDATE board_folders SET name = ?4, parent_id = ?3, version = version + 1
           WHERE id = ?1 AND version = ?2 AND ?1 NOT IN (SELECT id FROM above WHERE id IS NOT NULL)`,
        )
        .bind(folder.id, change.version, parentId, change.name ?? folder.name)
        .run();
      if (saved.meta.changes === 0) throw new ApiError("conflict");
      return json(await own(db, userId, folder.id));
    },
  },
  {
    method: "DELETE",
    path: "/api/folders/:folderId",
    async handler(context) {
      const { folder } = await inPath(context);
      const db = context.env.DB;
      const parent = "(SELECT parent_id FROM board_folders WHERE id = ?1)";
      await db.batch([
        db.prepare(`UPDATE boards SET folder_id = ${parent} WHERE folder_id = ?1`).bind(folder.id),
        db.prepare(`UPDATE board_folders SET parent_id = ${parent} WHERE parent_id = ?1`).bind(folder.id),
        db.prepare("DELETE FROM board_folders WHERE id = ?1").bind(folder.id),
      ]);
      return json({ status: "ok" });
    },
  },
  {
    method: "PUT",
    path: "/api/boards/:boardId/folder",
    async handler(context) {
      const userId = await requireUser(context);
      const { folderId } = parseBoardFolder(context.body);
      const boardId = context.params.boardId!;
      // One's own board, with its space's license.
      await requireAccess(context, { action: "board.change", boardId });
      const db = context.env.DB;
      const board = await findBoard(db, boardId);
      if (folderId !== null && (await own(db, userId, folderId)).organizationId !== board.organizationId)
        throw new ApiError("not_found");
      // An assignment's board isn't in My boards, so it is in no folder.
      if (await db.prepare("SELECT 1 AS there FROM assignments WHERE board_id = ?1").bind(boardId).first())
        throw new ApiError("conflict");
      await db.prepare("UPDATE boards SET folder_id = ?2 WHERE id = ?1").bind(boardId, folderId).run();
      return json(await findBoard(db, boardId));
    },
  },
];
