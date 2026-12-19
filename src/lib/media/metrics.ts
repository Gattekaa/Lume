import type { RefObject } from "react";
import type { Peer, VideoMetrics } from "./types";

const METRICS_INTERVAL_MS = 2000;
export interface MediaMetrics {
  uploadKbps: number;
  incoming: Record<string, VideoMetrics>;
  limitation: string | null;
  capture: VideoMetrics | null;
}
type Options = {
  reportScreen: () => void;
  screenRef: RefObject<MediaStream | null>;
  peers: RefObject<Map<string, Peer>>;
  isDisposed: () => boolean;
  onMetrics: (metrics: MediaMetrics) => void;
};

async function readPeerMetrics(peer: Peer) {
  const stats = await peer.pc.getStats();
  let bytesSent = 0;
  let timestamp = 0;
  let incoming: VideoMetrics | undefined;
  let limitation: string | null = null;
  stats.forEach((item) => {
    if (
      item.type === "inbound-rtp" &&
      item.kind === "video" &&
      item.frameWidth > 0 &&
      item.frameHeight > 0
    ) {
      incoming = {
        width: item.frameWidth,
        height: item.frameHeight,
        fps: item.framesPerSecond,
      };
    }
    if (item.type !== "outbound-rtp") return;
    if (
      item.kind === "video" &&
      ["bandwidth", "cpu"].includes(item.qualityLimitationReason)
    )
      limitation = item.qualityLimitationReason;
    if (!item.isRemote) {
      bytesSent += item.bytesSent ?? 0;
      timestamp = Math.max(timestamp, item.timestamp);
    }
  });
  let uploadKbps = 0;
  if (peer.timestamp && timestamp > peer.timestamp && bytesSent >= peer.bytes) {
    uploadKbps = ((bytesSent - peer.bytes) * 8) / (timestamp - peer.timestamp);
  }
  peer.bytes = bytesSent;
  peer.timestamp = timestamp;
  return { uploadKbps, incoming, limitation };
}

export function startMediaMetrics({
  reportScreen,
  screenRef,
  peers,
  isDisposed,
  onMetrics,
}: Options) {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let sourceDimensions = "";

  function synchronizeSourceDimensions() {
    const source = screenRef.current?.getVideoTracks()[0];
    const settings = source?.getSettings();
    const dimensions =
      source && settings?.width && settings.height
        ? `${source.id}:${settings.width}x${settings.height}`
        : "";
    if (dimensions !== sourceDimensions) {
      sourceDimensions = dimensions;
      if (dimensions)
        for (const peer of peers.current.values()) peer.syncTracks();
    }
  }

  async function collectMetrics() {
    reportScreen();
    synchronizeSourceDimensions();
    const result: MediaMetrics = {
      uploadKbps: 0,
      incoming: {},
      limitation: null,
      capture: null,
    };
    for (const [participantId, peer] of peers.current) {
      if (stopped || isDisposed()) return;
      try {
        const metrics = await readPeerMetrics(peer);
        if (peers.current.get(participantId) !== peer) continue;
        result.uploadKbps += metrics.uploadKbps;
        if (metrics.incoming) result.incoming[participantId] = metrics.incoming;
        result.limitation = metrics.limitation ?? result.limitation;
      } catch {
        /* A connection may close while getStats is pending. */
      }
    }
    const settings = screenRef.current?.getVideoTracks()[0]?.getSettings();
    if (settings?.width && settings.height)
      result.capture = {
        width: settings.width,
        height: settings.height,
        fps: settings.frameRate,
      };
    result.uploadKbps = Math.round(result.uploadKbps);
    if (!stopped && !isDisposed()) onMetrics(result);
  }

  async function poll() {
    try {
      await collectMetrics();
    } finally {
      if (!stopped && !isDisposed())
        timer = setTimeout(poll, METRICS_INTERVAL_MS);
    }
  }
  timer = setTimeout(poll, METRICS_INTERVAL_MS);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
