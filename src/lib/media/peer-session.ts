import type { RefObject } from "react";
import type { RoomState } from "../../../shared/protocol";
import { clientId } from "../client-id";
import { DEFAULT_PLAYBACK_PREFERENCES } from "../media-quality";
import { subscribeMediaSignals } from "../media-signals";
import { createChannelBinder } from "./channel";
import type { ChannelMessage } from "./channel-message";
import { CONNECTION_TIMEOUT, NEGOTIATION_ERROR, NETWORK_ERROR } from "./errors";
import { startMediaMetrics, type MediaMetrics } from "./metrics";
import { bindPeerEvents } from "./peer-events";
import { bindPeerSenders } from "./senders";
import { createSignalHandler } from "./signaling";
import type { Peer, RoomSocket } from "./types";

export const iceServers: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
];
export interface LocalMediaSources {
  screenRef: RefObject<MediaStream | null>;
  screenWire: RefObject<MediaStream | null>;
  micRef: RefObject<MediaStream | null>;
  micWire: RefObject<MediaStream | null>;
  epoch: RefObject<number>;
  stopScreen: () => void;
  stopMic: () => void;
}
export interface PeerTransport {
  peers: RefObject<Map<string, Peer>>;
  failedPeers: RefObject<Set<string>>;
  closePeer: (id: string) => void;
  announce: () => void;
  refreshTracks: () => void;
  reportScreen: () => void;
}
export interface PeerSessionEvents {
  onStreams: (
    participantId: string,
    streams: { screen?: MediaStream; audio?: MediaStream },
  ) => void;
  onStatus: (participantId: string, status: string) => void;
  onError: (message: string) => void;
  onConnected: () => void;
  onPlaybackApplied: (
    message: Extract<ChannelMessage, { type: "playback-applied" }>,
  ) => void;
  onMetrics: (metrics: MediaMetrics) => void;
}
export interface PeerSessionOptions {
  socket: RoomSocket;
  selfId: string;
  roomRef: RefObject<RoomState | null>;
  sources: LocalMediaSources;
  transport: PeerTransport;
  events: PeerSessionEvents;
}

function createPeerState(
  selfId: string,
  participantId: string,
  screen: MediaStream,
  microphone: MediaStream,
): Peer {
  const pc = new RTCPeerConnection({ iceServers, bundlePolicy: "max-bundle" });
  // Negotiate stable slots and stream IDs before capture begins. Later starts,
  // stops and source changes only replace tracks on the existing senders.
  const senders = new Map<string, RTCRtpSender>();
  for (const [role, kind, stream] of [
    ["screen-video", "video", screen],
    ["screen-audio", "audio", screen],
    ["mic", "audio", microphone],
  ] as const) {
    const transceiver = pc.addTransceiver(kind, {
      direction: "sendrecv",
      streams: [stream],
    });
    senders.set(role, transceiver.sender);
  }
  const peer: Peer = {
    generation: clientId(),
    remoteGeneration: null,
    pc,
    makingOffer: false,
    ignoreOffer: false,
    settingAnswer: false,
    started: selfId < participantId,
    operations: Promise.resolve(),
    candidates: [],
    streams: new Map(),
    senders,
    syncTracks: () => {},
    remoteScreen: null,
    remoteMic: null,
    bytes: 0,
    timestamp: 0,
    requested: { ...DEFAULT_PLAYBACK_PREFERENCES },
    preferenceVersion: -1,
    appliedPreferenceVersion: -1,
    screenSource: null,
  };
  return peer;
}

/** Owns browser connections and reports domain events, independently of React state. */
export function createPeerSession({
  socket,
  selfId,
  roomRef,
  sources,
  transport,
  events,
}: PeerSessionOptions) {
  const { screenRef, screenWire, micRef, micWire, epoch, stopScreen, stopMic } =
    sources;
  const {
    peers,
    failedPeers,
    closePeer,
    announce,
    refreshTracks,
    reportScreen,
  } = transport;
  let disposed = false;
  let reconnecting = false;
  const screenStream = (screenWire.current ??= new MediaStream());
  const microphoneStream = (micWire.current ??= new MediaStream());
  const publishStreams = (id: string, peer: Peer) => {
    if (!isActivePeer(id, peer)) return;
    const screen = peer.remoteScreen
      ? peer.streams.get(peer.remoteScreen)
      : undefined;
    const voice = peer.remoteMic ? peer.streams.get(peer.remoteMic) : undefined;
    events.onStreams(id, { screen, audio: voice });
  };
  const create = (id: string): Peer => {
    const existing = peers.current.get(id);
    if (existing && existing.pc.signalingState !== "closed") return existing;
    const peer = createPeerState(
      selfId,
      id,
      screenStream,
      microphoneStream,
    );
    const pc = peer.pc;
    peers.current.set(id, peer);
    events.onStatus(id, "conectando");
    const fail = () => {
      if (!isActivePeer(id, peer) || pc.connectionState === "connected") return;
      failedPeers.current.add(id);
      events.onStatus(id, "falha");
      events.onError(NETWORK_ERROR);
      closePeer(id);
    };
    peer.timer = setTimeout(fail, CONNECTION_TIMEOUT);
    const bindChannel = createChannelBinder({
      id,
      peer,
      peers,
      roomRef,
      announce,
      isDisposed: () => disposed,
      publishStreams,
      onPlaybackApplied: events.onPlaybackApplied,
    });
    // Only the stable initiator creates the data channel. Media slots are part
    // of the initial offer, whether capture has already started or not.
    if (selfId < id) bindChannel(pc.createDataChannel("media-state"));
    pc.ondatachannel = (event) => bindChannel(event.channel);
    bindPeerEvents({
      participantId: id,
      peer,
      socket,
      isCurrent: () => peers.current.get(id) === peer,
      enqueue,
      onStreamsChanged: () => publishStreams(id, peer),
      onConnected: () => {
        events.onStatus(id, "conectado");
        if (!failedPeers.current.size) events.onConnected();
        announce();
      },
      onReconnecting: () => events.onStatus(id, "reconectando"),
      onFailed: fail,
    });
    bindPeerSenders(
      id,
      peer,
      { screenRef, screenWire, micRef, micWire },
      enqueue,
      () => !disposed && peers.current.get(id) === peer,
      announce,
    );
    pc.onsignalingstatechange = () => {
      if (pc.signalingState === "stable") peer.syncTracks();
    };
    refreshTracks();
    return peer;
  };
  function isActivePeer(id: string, peer: Peer) {
    return (
      !disposed &&
      peers.current.get(id) === peer &&
      peer.pc.signalingState !== "closed"
    );
  }
  function enqueue(id: string, peer: Peer, operation: () => Promise<void>) {
    peer.operations = peer.operations
      .then(async () => {
        if (isActivePeer(id, peer)) await operation();
      })
      .catch((cause: unknown) => {
        if (!isActivePeer(id, peer)) return;
        console.warn("[entre:media]", {
          phase: "negotiation",
          name: cause instanceof Error ? cause.name : "Error",
          state: peer.pc.signalingState,
        });
        failedPeers.current.add(id);
        events.onStatus(id, "falha");
        events.onError(NEGOTIATION_ERROR);
        closePeer(id);
      });
  }
  const onSignal = createSignalHandler({
    socket,
    selfId,
    roomRef,
    peers,
    failedPeers,
    isDisposed: () => disposed,
    closePeer,
    create,
    enqueue,
  });
  const disconnect = (reason: string) => {
    const temporary = [
      "transport close",
      "transport error",
      "ping timeout",
    ].includes(reason);
    reconnecting = temporary;
    failedPeers.current.clear();
    if (!temporary) {
      epoch.current++;
      stopScreen();
      stopMic();
    }
    for (const [id, peer] of peers.current) {
      // Signaling is independent of RTP: keep established video, voice and data
      // channels running while the socket rotates. Retry unfinished handshakes.
      if (temporary && peer.pc.connectionState === "connected") continue;
      closePeer(id);
      events.onStatus(id, "reconectando");
    }
  };
  const resume = (state: RoomState) => {
    if (
      !reconnecting ||
      !state.participants.some((p) => p.id === selfId && p.online)
    )
      return;
    reconnecting = false;
    failedPeers.current.clear();
    socket.emit("media:status", {
      mic: !!micRef.current
        ?.getAudioTracks()
        .some((track) => track.readyState === "live"),
      speaking: false,
    });
    announce();
  };
  const unsubscribeSignals = subscribeMediaSignals(socket, onSignal);
  socket.on("disconnect", disconnect);
  socket.on("room:state", resume);
  const stopMetrics = startMediaMetrics({
    reportScreen,
    screenRef,
    peers,
    isDisposed: () => disposed,
    onMetrics: events.onMetrics,
  });
  function dispose() {
    disposed = true;
    epoch.current++;
    stopMetrics();
    unsubscribeSignals();
    socket.off("disconnect", disconnect);
    socket.off("room:state", resume);
    stopScreen();
    stopMic();
    for (const id of [...peers.current.keys()]) closePeer(id);
  }
  function connectPeer(id: string) {
    const existing = peers.current.get(id);
    const peer = create(id);
    if (peer !== existing) {
      // A reloaded page has a new media generation; a socket rotation does not.
      // Introduce it even when this side is waiting for the initial SDP offer.
      socket.emit("rtc:signal", { to: id, connectionId: peer.generation });
    }
    return peer;
  }
  return { connectPeer, dispose };
}
