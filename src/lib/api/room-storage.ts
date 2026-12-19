import type { JoinResult } from "../../../shared/protocol";

const accessKey = (roomId: string) => `entre:room:${roomId}`;
const inviteKey = (roomId: string) => `entre:invite:${roomId}`;
const JOINED_INVITE_PREFIX = "entre:joined:";

function parseStoredAccess(value: string | null): JoinResult | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return null;
    if (
      !("roomId" in parsed) ||
      typeof parsed.roomId !== "string" ||
      !("participantId" in parsed) ||
      typeof parsed.participantId !== "string" ||
      !("token" in parsed) ||
      typeof parsed.token !== "string" ||
      !("role" in parsed) ||
      (parsed.role !== "owner" && parsed.role !== "guest")
    )
      return null;
    return {
      roomId: parsed.roomId,
      participantId: parsed.participantId,
      token: parsed.token,
      role: parsed.role,
    };
  } catch {
    return null;
  }
}

export function remember(access: JoinResult, invite?: string): void {
  sessionStorage.setItem(accessKey(access.roomId), JSON.stringify(access));
  if (invite) sessionStorage.setItem(inviteKey(access.roomId), invite);
}

export function recalled(roomId: string): JoinResult | null {
  return readStoredAccess(accessKey(roomId));
}

/** Explicit exit forgets the room capability and all invites resumed by this tab. */
export function forget(roomId: string): void {
  sessionStorage.removeItem(accessKey(roomId));
  sessionStorage.removeItem(inviteKey(roomId));
  for (const key of Object.keys(sessionStorage)) {
    if (!key.startsWith(JOINED_INVITE_PREFIX)) continue;
    const access = parseStoredAccess(sessionStorage.getItem(key));
    if (!access || access.roomId === roomId) sessionStorage.removeItem(key);
  }
}

export function recallJoinedInvite(invite: string): JoinResult | null {
  return readStoredAccess(`${JOINED_INVITE_PREFIX}${invite}`);
}

export function rememberJoinedInvite(invite: string, access: JoinResult): void {
  sessionStorage.setItem(
    `${JOINED_INVITE_PREFIX}${invite}`,
    JSON.stringify(access),
  );
}

function readStoredAccess(key: string): JoinResult | null {
  try {
    return parseStoredAccess(sessionStorage.getItem(key));
  } catch {
    // Browsers may deny storage access; treat it as missing room access.
    return null;
  }
}
