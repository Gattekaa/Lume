import { CONNECTION_TIMEOUT } from "./errors";
import type { Peer, RoomSocket } from "./types";
const ICE_RESTART_DELAY_MS = 2500;
type Options = {
  participantId: string;
  peer: Peer;
  socket: RoomSocket;
  isCurrent: () => boolean;
  enqueue: (id: string, peer: Peer, operation: () => Promise<void>) => void;
  onStreamsChanged: () => void;
  onConnected: () => void;
  onReconnecting: () => void;
  onFailed: () => void;
};
export function bindPeerEvents({
  participantId,
  peer,
  socket,
  isCurrent,
  enqueue,
  onStreamsChanged,
  onConnected,
  onReconnecting,
  onFailed,
}: Options) {
  const id = participantId;
  const pc = peer.pc;
  pc.onicecandidate = (event) => {
    if (event.candidate)
      socket.emit("rtc:signal", {
        to: id,
        connectionId: peer.generation,
        replyTo: peer.remoteGeneration ?? undefined,
        candidate: event.candidate.toJSON(),
      });
  };
  pc.ontrack = (event) => {
    for (const stream of event.streams) {
      peer.streams.set(stream.id, stream);
      stream.onaddtrack = () => onStreamsChanged();
      stream.onremovetrack = () => onStreamsChanged();
    }
    onStreamsChanged();
  };
  pc.onnegotiationneeded = () => {
    enqueue(id, peer, async () => {
      if (!peer.started || pc.signalingState !== "stable") return;
      try {
        peer.makingOffer = true;
        await pc.setLocalDescription();
        if (pc.localDescription && isCurrent())
          socket.emit("rtc:signal", {
            to: id,
            connectionId: peer.generation,
            replyTo: peer.remoteGeneration ?? undefined,
            description: pc.localDescription.toJSON(),
          });
      } finally {
        peer.makingOffer = false;
      }
    });
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "connected") {
      clearTimeout(peer.timer);
      clearTimeout(peer.reconnectTimer);
      onConnected();
    } else if (pc.connectionState === "disconnected") {
      onReconnecting();
      clearTimeout(peer.reconnectTimer);
      peer.reconnectTimer = setTimeout(() => {
        if (pc.connectionState === "disconnected") {
          pc.restartIce();
          clearTimeout(peer.timer);
          peer.timer = setTimeout(onFailed, CONNECTION_TIMEOUT);
        }
      }, ICE_RESTART_DELAY_MS);
    } else if (pc.connectionState === "failed") onFailed();
  };
}
