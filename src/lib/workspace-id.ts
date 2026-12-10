export const WS_COOKIE = "scribe_ws";
export const WS_HEADER = "x-scribe-workspace";

/** 16 random bytes, base64url: 22 characters. */
export const isWorkspaceId = (v: string) => /^[A-Za-z0-9_-]{22}$/.test(v);
