import type { RefObject } from "react";
import type { RoomState } from "../../../shared/protocol";
import type { Peer, RoomSocket, Wire } from "./types";
type Options = {
  socket: RoomSocket;
  selfId: string;
  roomRef: RefObject<RoomState | null>;
  peers: RefObject<Map<string, Peer>>;
  failedPeers: RefObject<Set<string>>;
  isDisposed: () => boolean;
  closePeer: (id: string) => void;
  create: (id: string) => Peer;
  enqueue: (id: string, peer: Peer, operation: () => Promise<void>) => void;
};
export function createSignalHandler({
  socket,
  selfId,
  roomRef,
  peers,
  failedPeers,
  isDisposed,
  closePeer,
  create,
  enqueue,
}: Options) {
  function matchesRemote(
    pc: RTCPeerConnection,
    candidate: RTCIceCandidateInit,
  ) {
    if (!pc.remoteDescription) return false;
    if (!candidate.usernameFragment) return true;
    return (pc.remoteDescription.sdp ?? "")
      .split(/\r?\n/)
      .some((line) => line === `a=ice-ufrag:${candidate.usernameFragment}`);
  }
  async function addCandidate(peer: Peer, candidate: RTCIceCandidateInit) {
    try {
      await peer.pc.addIceCandidate(candidate);
    } catch (cause) {
      // One stale/unusable candidate does not invalidate all available paths.
      // Connection failure is handled by ICE state and the bounded timer.
      if (!peer.ignoreOffer && peer.pc.signalingState !== "closed")
        console.warn("[entre:media]", {
          phase: "candidate",
          name: cause instanceof Error ? cause.name : "Error",
        });
    }
  }
  const onSignal = (signal: Wire) => {
    if (
      isDisposed() ||
      !socket.connected ||
      roomRef.current?.closed ||
      !roomRef.current?.participants.some(
        (p) => p.id === signal.from && p.online,
      )
    )
      return;
    const existing = peers.current.get(signal.from);
    const introduction =
      !!signal.connectionId &&
      !signal.replyTo &&
      !signal.description &&
      !signal.candidate &&
      !signal.restart;
    const initialOffer =
      !!signal.connectionId &&
      signal.description?.type === "offer" &&
      !signal.replyTo;
    // Database relays may deliver an initial offer before its introduction.
    // Either packet identifies the replacement session; targeted replies don't.
    const newSession = introduction || initialOffer;
    if (newSession) failedPeers.current.delete(signal.from);
    if (
      newSession &&
      existing?.remoteGeneration &&
      existing.remoteGeneration !== signal.connectionId
    ) {
      closePeer(signal.from);
    }
    if (signal.restart) {
      failedPeers.current.delete(signal.from);
      closePeer(signal.from);
      create(signal.from);
      return;
    }
    if (failedPeers.current.has(signal.from)) {
      if (signal.description?.type !== "offer") return;
      failedPeers.current.delete(signal.from);
    }
    const peer = create(signal.from);
    const pc = peer.pc;
    enqueue(signal.from, peer, async () => {
      if (signal.replyTo && signal.replyTo !== peer.generation) return;
      if (signal.connectionId) {
        if (
          peer.remoteGeneration &&
          peer.remoteGeneration !== signal.connectionId
        )
          return;
        peer.remoteGeneration = signal.connectionId;
      }
      if (signal.description) {
        const description = signal.description;
        const ready =
          !peer.makingOffer &&
          (pc.signalingState === "stable" || peer.settingAnswer);
        const collision = description.type === "offer" && !ready;
        peer.ignoreOffer = selfId < signal.from && collision;
        if (peer.ignoreOffer) return;
        peer.settingAnswer = description.type === "answer";
        try {
          await pc.setRemoteDescription(description);
        } finally {
          peer.settingAnswer = false;
        }
        peer.started = true;
        const candidates = peer.candidates.splice(0);
        for (const candidate of candidates)
          if (matchesRemote(pc, candidate)) await addCandidate(peer, candidate);
        if (description.type === "offer") {
          await pc.setLocalDescription();
          if (pc.localDescription && peers.current.get(signal.from) === peer)
            socket.emit("rtc:signal", {
              to: signal.from,
              connectionId: peer.generation,
              replyTo: peer.remoteGeneration ?? undefined,
              description: pc.localDescription.toJSON(),
            });
          // A data-only initial offer cannot carry the responder's existing
          // screen/mic. Negotiate those tracks after the first stable answer.
          if (
            pc
              .getTransceivers()
              .some(
                (t) =>
                  t.sender.track &&
                  t.currentDirection !== "sendrecv" &&
                  t.currentDirection !== "sendonly",
              )
          )
            pc.onnegotiationneeded?.(new Event("negotiationneeded"));
        }
      } else if (signal.candidate && !peer.ignoreOffer) {
        if (matchesRemote(pc, signal.candidate))
          await addCandidate(peer, signal.candidate);
        else if (peer.candidates.length < 100)
          peer.candidates.push(signal.candidate);
      }
    });
  };

  return onSignal;
}
