"use client";

import { clientId } from "@/lib/client-id";
import { usePlaybackPreferences } from "./media/use-playback-preferences";

import { useCallback, useEffect, useRef, useState } from "react";
import type { MediaProps, Peer, VideoMetrics } from "./media/types";
import { useMicrophone } from "./media/use-microphone";
import { usePeerConnections } from "./media/use-peer-connections";
import { useScreenShare } from "./media/use-screen-share";

import { NEGOTIATION_ERROR, NETWORK_ERROR } from "./media/errors";

function updateRemoteStream(
  streams: Record<string, MediaStream>,
  participantId: string,
  stream?: MediaStream,
) {
  const updated = { ...streams };
  if (stream) updated[participantId] = stream;
  else delete updated[participantId];
  return updated;
}

export type { VideoMetrics } from "./media/types";
export { iceServers } from "./media/use-peer-connections";
export function useMedia({ socket, room, roomSnapshot, selfId }: MediaProps) {
  const [remoteScreens, setRemoteScreens] = useState<
    Record<string, MediaStream>
  >({});
  const [remoteAudio, setRemoteAudio] = useState<Record<string, MediaStream>>(
    {},
  );
  const [error, setError] = useState<string | null>(null);
  const [connections, setConnections] = useState<Record<string, string>>({});
  const [uploadKbps, setUploadKbps] = useState(0);
  const [captureMetrics, setCaptureMetrics] = useState<VideoMetrics | null>(
    null,
  );
  const [remoteMetrics, setRemoteMetrics] = useState<
    Record<string, VideoMetrics>
  >({});
  const [qualityLimitation, setQualityLimitation] = useState<string | null>(
    null,
  );
  const roomRef = roomSnapshot;
  const socketRef = useRef(socket);
  socketRef.current = socket;
  const screenRef = useRef<MediaStream | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const screenWire = useRef<MediaStream | null>(null);
  const micWire = useRef<MediaStream | null>(null);
  const peers = useRef(new Map<string, Peer>());
  const failedPeers = useRef(new Set<string>());
  const createRef = useRef<(id: string) => Peer>(() => {
    throw new Error("Mídia indisponível");
  });
  const epoch = useRef(0);

  const broadcastPreferences = useRef<() => void>(() => {});
  const playback = usePlaybackPreferences({
    presenterId: room?.presenterId,
    roomRef,
    peers,
    broadcastRef: broadcastPreferences,
  });
  const {
    quality,
    frameRate,
    priority,
    qualityNotice,
    qualityChanging,
    setQualityNotice,
    qualityRef,
    frameRateRef,
    priorityRef,
    preferenceVersion,
    setQuality,
    setFrameRate,
    setPriority,
    retryQuality,
  } = playback;

  const status = useCallback((id: string, value: string) => {
    setConnections((previous) => ({ ...previous, [id]: value }));
  }, []);
  const lastScreenReport = useRef<string | null>(null);
  const reportScreen = useCallback(() => {
    const connection = socketRef.current;
    const snapshot = roomRef.current;
    if (
      !connection?.connected ||
      !snapshot?.participants.some((p) => p.id === selfId && p.online)
    )
      return;
    const active =
      snapshot.presenterId === selfId &&
      !!screenRef.current
        ?.getVideoTracks()
        .some((track) => track.readyState === "live");
    const key = `${connection.id}:${active}`;
    if (lastScreenReport.current === key) return;
    lastScreenReport.current = key;
    connection
      .timeout(5000)
      .emit("screen:status", { active }, (error, result) => {
        if ((error || !result?.ok) && lastScreenReport.current === key)
          lastScreenReport.current = null;
      });
  }, [selfId, roomRef]);
  const announce = useCallback(() => {
    reportScreen();
    const payload = JSON.stringify({
      type: "media",
      screen: screenRef.current ? (screenWire.current?.id ?? null) : null,
      mic: micRef.current ? (micWire.current?.id ?? null) : null,
    });
    for (const peer of peers.current.values()) {
      if (peer.channel?.readyState === "open") {
        peer.channel.send(payload);
        peer.channel.send(
          JSON.stringify({
            type: "playback-preferences",
            version: preferenceVersion.current,
            preferences: {
              quality: qualityRef.current,
              frameRate: frameRateRef.current,
              priority: priorityRef.current,
            },
          }),
        );
      }
    }
  }, [reportScreen]);
  broadcastPreferences.current = announce;

  const refreshTracks = useCallback(() => {
    // Stable stream identities and senders survive source changes. Only media
    // tracks are replaced, so screen/window switches do not grow SDP m-lines.
    for (const [wire, source] of [
      [screenWire, screenRef],
      [micWire, micRef],
    ] as const) {
      if (source.current && !wire.current) wire.current = new MediaStream();
      const wanted = source.current?.getTracks() ?? [];
      for (const track of wire.current?.getTracks() ?? [])
        if (!wanted.includes(track)) wire.current?.removeTrack(track);
      for (const track of wanted)
        if (!wire.current?.getTracks().includes(track))
          wire.current?.addTrack(track);
    }
    for (const peer of peers.current.values()) peer.syncTracks();
    announce();
  }, [announce]);
  const { mic, speaking, devices, stopMic, toggleMic } = useMicrophone({
    socketRef,
    epoch,
    refreshTracks,
    setError,
    micRef,
  });
  const { localScreen, captureHasAudio, startScreen, stopScreen } =
    useScreenShare({
      selfId,
      socketRef,
      roomRef,
      screenRef,
      epoch,
      refreshTracks,
      setError,
      setCaptureMetrics,
      setQualityLimitation,
      setQualityNotice,
    });

  const closePeer = useCallback((id: string) => {
    const peer = peers.current.get(id);
    if (!peer) return;
    clearTimeout(peer.timer);
    clearTimeout(peer.reconnectTimer);
    peer.senders.get("screen-video")?.track?.stop();
    peer.pc.onconnectionstatechange = null;
    peer.pc.onnegotiationneeded = null;
    peer.pc.onicecandidate = null;
    peer.pc.ontrack = null;
    peer.pc.ondatachannel = null;
    peer.pc.onsignalingstatechange = null;
    if (peer.channel) {
      peer.channel.onopen = null;
      peer.channel.onmessage = null;
      peer.channel.close();
    }
    peer.pc.close();
    peers.current.delete(id);
    setRemoteScreens((previous) => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
    setRemoteAudio((previous) => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
    setRemoteMetrics((previous) => {
      const next = { ...previous };
      delete next[id];
      return next;
    });
  }, []);

  usePeerConnections({
    socket,
    selfId,
    roomId: room?.id,
    roomRef,
    createRef,
    sources: {
      screenRef,
      screenWire,
      micRef,
      micWire,
      epoch,
      stopScreen,
      stopMic,
    },
    transport: {
      peers,
      failedPeers,
      closePeer,
      announce,
      refreshTracks,
      reportScreen,
    },
    events: {
      onStreams: (participantId, streams) => {
        setRemoteScreens((previous) =>
          updateRemoteStream(previous, participantId, streams.screen),
        );
        setRemoteAudio((previous) =>
          updateRemoteStream(previous, participantId, streams.audio),
        );
      },
      onStatus: status,
      onError: setError,
      onConnected: () =>
        setError((current) =>
          current === NETWORK_ERROR || current === NEGOTIATION_ERROR
            ? null
            : current,
        ),
      onPlaybackApplied: playback.acknowledge,
      onMetrics: (metrics) => {
        setUploadKbps(metrics.uploadKbps);
        setRemoteMetrics(metrics.incoming);
        setQualityLimitation(metrics.limitation);
        if (metrics.capture) setCaptureMetrics(metrics.capture);
      },
    },
  });

  const memberKey =
    room?.participants
      .filter((p) => p.online && p.id !== selfId)
      .map((p) => p.id)
      .sort()
      .join(",") ?? "";
  useEffect(() => {
    const snapshot = roomRef.current;
    if (
      !socket?.connected ||
      !snapshot ||
      snapshot.closed ||
      typeof RTCPeerConnection === "undefined"
    )
      return;
    const members = new Set(
      snapshot.participants.map((participant) => participant.id),
    );
    const ids = new Set(
      snapshot.participants
        .filter((p) => p.online && p.id !== selfId)
        .map((p) => p.id),
    );
    for (const id of failedPeers.current)
      if (!ids.has(id)) failedPeers.current.delete(id);
    for (const id of [...peers.current.keys()])
      if (!members.has(id)) {
        closePeer(id);
        setConnections((previous) => {
          const next = { ...previous };
          delete next[id];
          return next;
        });
      }
    for (const id of ids)
      if (!peers.current.has(id) && !failedPeers.current.has(id))
        createRef.current(id);
    // Offline signaling presence does not end an established media connection.
    // Removal/expiry still closes it; online members can start missing peers.
  }, [memberKey, socket, room, closePeer]);

  useEffect(() => {
    const snapshot = roomRef.current;
    if (
      snapshot?.closed ||
      (snapshot && !snapshot.participants.some((p) => p.id === selfId))
    ) {
      epoch.current++;
      stopScreen();
      stopMic();
      for (const id of [...peers.current.keys()]) closePeer(id);
    } else if (screenRef.current && snapshot?.presenterId !== selfId)
      stopScreen();
  }, [
    room?.closed,
    room?.presenterId,
    room?.participants,
    selfId,
    stopScreen,
    stopMic,
    closePeer,
  ]);

  const retry = useCallback(() => {
    setError(null);
    failedPeers.current.clear();
    if (typeof RTCPeerConnection === "undefined") {
      setError("WebRTC indisponível neste navegador.");
      return;
    }
    for (const id of [...peers.current.keys()]) closePeer(id);
    for (const participant of roomRef.current?.participants ?? []) {
      if (
        participant.id !== selfId &&
        participant.online &&
        socketRef.current?.connected
      ) {
        socketRef.current.emit("rtc:signal", {
          to: participant.id,
          restart: clientId(),
        });
        createRef.current(participant.id);
      }
    }
  }, [selfId, closePeer]);

  // Peer metadata cannot authorize presentation: only the server room snapshot can.
  const authorizedScreens =
    room?.presenterId && remoteScreens[room.presenterId]
      ? { [room.presenterId]: remoteScreens[room.presenterId] }
      : {};
  return {
    localScreen,
    remoteScreens: authorizedScreens,
    remoteAudio,
    mic,
    speaking,
    error,
    connections,
    devices,
    startScreen,
    stopScreen,
    toggleMic,
    retry,
    uploadKbps,
    captureHasAudio,
    quality,
    setQuality,
    frameRate,
    setFrameRate,
    priority,
    setPriority,
    retryQuality,
    qualityNotice,
    qualityChanging,
    captureMetrics,
    remoteMetrics,
    qualityLimitation,
  };
}
