import type { ServerEvents } from "../../shared/protocol";
export type IncomingMediaSignal = Parameters<ServerEvents["rtc:signal"]>[0];
export interface MediaSignalSource {
  on(
    event: "rtc:signal",
    listener: (signal: IncomingMediaSignal) => void,
  ): unknown;
  on(event: "disconnect", listener: () => void): unknown;
}
type Listener = (signal: IncomingMediaSignal) => void;
type Inbox = { pending: IncomingMediaSignal[]; listener: Listener | null };
const inboxes = new WeakMap<MediaSignalSource, Inbox>();
const MAX_PENDING = 256;
/** Install synchronously before connect(), not after a React commit/effect. */
export function prepareMediaSignals(socket: MediaSignalSource): Inbox {
  const existing = inboxes.get(socket);
  if (existing) return existing;
  const inbox: Inbox = { pending: [], listener: null };
  inboxes.set(socket, inbox);
  socket.on("rtc:signal", (signal) => {
    if (inbox.listener) {
      inbox.listener(signal);
      return;
    }
    if (inbox.pending.length >= MAX_PENDING) {
      const candidate = inbox.pending.findIndex((item) => item.candidate);
      inbox.pending.splice(candidate < 0 ? 0 : candidate, 1);
    }
    inbox.pending.push(signal);
  });
  socket.on("disconnect", () => {
    inbox.pending.length = 0;
  });
  return inbox;
}
/** Drain once the media lifecycle is ready; retain signals during effect replay. */
export function subscribeMediaSignals(
  socket: MediaSignalSource,
  listener: Listener,
): () => void {
  const inbox = prepareMediaSignals(socket);
  inbox.listener = listener;
  while (inbox.listener === listener && inbox.pending.length)
    listener(inbox.pending.shift()!);
  return () => {
    if (inbox.listener === listener) inbox.listener = null;
  };
}
