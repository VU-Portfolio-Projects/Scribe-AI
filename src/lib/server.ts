import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { getDb } from "../db/client";
import { LIMITS, clientKey, hit } from "./limits";
import { StoreError, createWorkspace, touchWorkspace, type Db } from "./store";
import { WS_HEADER, isWorkspaceId } from "./workspace-id";

export interface Ctx {
  d: Db;
  ws: string;
  ip: string;
}

/**
 * The database, this browser's workspace and a hashed client address. Creates
 * the workspace (with its sample project) on first use; new workspaces are
 * limited per network so a script without cookies can't fill the database.
 * Memoised per request, so a page and its metadata share one lookup.
 */
export const context = cache(async (): Promise<Ctx> => {
  const h = await headers();
  const ws = h.get(WS_HEADER);
  if (!ws || !isWorkspaceId(ws)) throw new StoreError(400, "no_workspace", "Your browser didn't send a workspace. Allow cookies for this site and reload.");
  const d = getDb();
  const ip = clientKey(h);
  if (!(await touchWorkspace(d, ws))) {
    await hit(d, `ws-new:${ip}`, LIMITS.newWorkspacePerIp());
    await createWorkspace(d, ws);
  }
  return { d, ws, ip };
});

/** Counts one change (create, add, pin, delete) against the workspace's hourly limit. */
export const countWrite = (c: Ctx) => hit(c.d, `write:${c.ws}`, LIMITS.writePerWorkspace());
