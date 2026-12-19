"use client";
import { useEffect, useRef, type RefObject } from "react";
import { createPeerSession, type PeerSessionOptions } from "./peer-session";
import type { Peer } from "./types";
export { iceServers } from "./peer-session";

type Options = Omit<PeerSessionOptions, "socket"> & {
  socket: PeerSessionOptions["socket"] | null;
  roomId?: string;
  createRef: RefObject<(id: string) => Peer>;
};

/** Room snapshots may change on every chat event; the session follows identity only. */
export function usePeerConnections(options: Options) {
  const latest = useRef(options);
  latest.current = options;
  const { socket, selfId, roomId, sources, transport } = options;
  const { stopMic, stopScreen } = sources;
  const { announce, closePeer, refreshTracks } = transport;
  useEffect(() => {
    if (
      !socket ||
      !selfId ||
      !roomId ||
      typeof RTCPeerConnection === "undefined"
    )
      return;
    const current = latest.current;
    const { roomRef, sources, transport, events } = current;
    const session = createPeerSession({
      socket,
      selfId,
      roomRef,
      sources,
      transport,
      events,
    });
    current.createRef.current = session.connectPeer;
    return session.dispose;
  }, [
    socket,
    selfId,
    roomId,
    announce,
    closePeer,
    refreshTracks,
    stopMic,
    stopScreen,
  ]);
}
