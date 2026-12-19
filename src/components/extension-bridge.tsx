"use client";
import { clientId } from "@/lib/client-id";
import { useEffect, useRef } from "react";
import type { Socket } from "socket.io-client";
import type {
  ClientEvents,
  ServerEvents,
  RoomState,
} from "../../shared/protocol";
/** Content-script bridge exports playback state only, never room capabilities. */
export function ExtensionBridge({
  socket,
  room,
  selfId,
}: {
  socket: Socket<ServerEvents, ClientEvents> | null;
  room: RoomState | null;
  selfId: string;
}) {
  const latest = useRef(room);
  latest.current = room;
  useEffect(() => {
    if (!socket) return;
    let offset = 0;
    const ping = () => {
      const at = Date.now();
      socket.timeout(4000).emit("clock:ping", at, (err, d) => {
        if (!err) offset = d.serverAt - (at + Date.now()) / 2;
      });
    };
    ping();
    const clock = setInterval(ping, 15000);
    const publish = () => {
      const r = latest.current;
      if (!r) return;
      window.postMessage(
        {
          source: "entre-room",
          type: "state",
          roomId: r.id,
          controller:
            r.participants.find((p) => p.id === selfId)?.role === "owner",
          watch: r.watch,
          serverNow: Date.now() + offset,
        },
        location.origin,
      );
    };
    const receive = (event: MessageEvent) => {
      if (
        event.source !== window ||
        event.origin !== location.origin ||
        event.data?.source !== "entre-extension"
      )
        return;
      if (event.data.type === "hello") {
        publish();
        return;
      }
      const d = event.data.watch;
      if (
        event.data.type !== "command" ||
        !d ||
        latest.current?.participants.find((p) => p.id === selfId)?.role !==
          "owner"
      )
        return;
      if (
        typeof d.content !== "string" ||
        !/^https:\/\/archive\.org\/details\/[a-zA-Z0-9_.-]+$/.test(d.content) ||
        !Number.isFinite(d.position) ||
        d.position < 0 ||
        typeof d.playing !== "boolean" ||
        typeof d.buffering !== "boolean"
      )
        return;
      socket
        .timeout(5000)
        .emit("watch:update", { ...d, clientId: clientId() }, () => {});
    };
    window.addEventListener("message", receive);
    const timer = setInterval(publish, 1000);
    return () => {
      clearInterval(clock);
      clearInterval(timer);
      window.removeEventListener("message", receive);
    };
  }, [socket, selfId]);
  return null;
}
