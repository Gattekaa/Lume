import type { RoomState } from "../../shared/protocol";

/** Broadcasts from different Function instances can arrive out of order. */
export function mergeRoomState(
  previous: RoomState | null,
  next: RoomState,
): RoomState {
  if (!previous || previous.id !== next.id) return next;
  if (
    previous.revision !== undefined &&
    next.revision !== undefined &&
    next.revision < previous.revision
  )
    return previous;
  const messages = new Map(
    [...next.messages, ...previous.messages].map((message) => [
      message.id,
      message,
    ]),
  );
  return {
    ...next,
    watch: previous.watch.seq > next.watch.seq ? previous.watch : next.watch,
    messages: [...messages.values()]
      .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))
      .slice(-100),
  };
}
