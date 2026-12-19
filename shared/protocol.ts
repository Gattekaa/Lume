/** v1. Backend is the authority. Tokens are opaque capabilities, never room ids. */
export type Role = "owner" | "guest";
export interface Participant {
  id: string;
  name: string;
  role: Role;
  online: boolean;
  mic: boolean;
  speaking: boolean;
}
export interface Message {
  id: string;
  clientId: string;
  participantId: string;
  name: string;
  text: string;
  at: number;
}
export interface WatchState {
  seq: number;
  content: string;
  position: number;
  playing: boolean;
  buffering: boolean;
  updatedAt: number;
}
export interface RoomState {
  revision?: number;
  id: string;
  title: string;
  closed: boolean;
  participants: Participant[];
  messages: Message[];
  presenterId: string | null;
  requests: string[];
  watch: WatchState;
  ownerAwayUntil: number | null;
}
export interface JoinResult {
  roomId: string;
  participantId: string;
  token: string;
  role: Role;
}
export interface CreateResult extends JoinResult {
  invite: string;
}
export type Ack<T = Record<string, never>> = (
  result: { ok: true; data: T } | { ok: false; error: string },
) => void;
/** Optional generation fields discard stale answers/candidates; restart resets only the authenticated pair. */
export interface Signal {
  to: string;
  connectionId?: string;
  replyTo?: string;
  restart?: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}
export interface ClientEvents {
  "room:join": (
    data: { roomId: string; token: string },
    ack: Ack<RoomState>,
  ) => void;
  "chat:send": (
    data: { clientId: string; text: string },
    ack: Ack<Message>,
  ) => void;
  "present:request": (ack: Ack) => void;
  "present:grant": (data: { participantId: string }, ack: Ack) => void;
  "present:stop": (ack: Ack) => void;
  "member:remove": (data: { participantId: string }, ack: Ack) => void;
  "room:close": (ack: Ack) => void;
  "invite:rotate": (ack: Ack<{ invite: string }>) => void;
  "screen:status": (data: { active: boolean }, ack: Ack) => void;
  "media:status": (data: { mic: boolean; speaking: boolean }) => void;
  "rtc:signal": (data: Signal) => void;
  "watch:update": (
    data: {
      content: string;
      position: number;
      playing: boolean;
      buffering: boolean;
      clientId: string;
    },
    ack: Ack<WatchState>,
  ) => void;
  "clock:ping": (
    clientAt: number,
    ack: (data: { serverAt: number; clientAt: number }) => void,
  ) => void;
  "room:leave": (ack: Ack) => void;
}
export interface ServerEvents {
  "room:state": (state: RoomState) => void;
  "chat:message": (message: Message) => void;
  "rtc:signal": (data: Omit<Signal, "to"> & { from: string }) => void;
  "room:removed": (reason: string) => void;
  "watch:state": (state: WatchState) => void;
}
/** HTTP without accounts or cookies. Failures {error}.
 * POST /rooms {title?,name?} -> CreateResult;
 * POST /invites/:invite/join {name?} -> JoinResult;
 * POST /rooms/:id/resume {token} -> JoinResult; GET /invites/:invite -> {title}.
 * Room-scoped owner capability is separate from invite and expires with the room.
 */
