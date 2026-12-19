import type { RefObject } from "react";
import type { RoomState } from "../../../shared/protocol";
import { readChannelMessage, type ChannelMessage } from "./channel-message";
import type { Peer } from "./types";

type PlaybackApplied = Extract<ChannelMessage, { type: "playback-applied" }>;
type Options = {
  id: string;
  peer: Peer;
  peers: RefObject<Map<string, Peer>>;
  roomRef: RefObject<RoomState | null>;
  announce: () => void;
  isDisposed: () => boolean;
  publishStreams: (id: string, peer: Peer) => void;
  onPlaybackApplied: (message: PlaybackApplied) => void;
};

function applyRequestedPreferences(
  peer: Peer,
  message: Extract<ChannelMessage, { type: "playback-preferences" }>,
) {
  if (message.version < peer.preferenceVersion) return;
  if (message.version === peer.preferenceVersion) {
    if (
      peer.appliedPreferenceVersion === message.version &&
      peer.channel?.readyState === "open"
    ) {
      peer.channel.send(
        JSON.stringify({
          type: "playback-applied",
          version: message.version,
          status: "applied",
        }),
      );
    }
    return;
  }
  peer.requested = message.preferences;
  peer.preferenceVersion = message.version;
  peer.appliedPreferenceVersion = -1;
  peer.syncTracks();
}

export function createChannelBinder(options: Options) {
  const {
    id,
    peer,
    peers,
    roomRef,
    announce,
    isDisposed,
    publishStreams,
    onPlaybackApplied,
  } = options;
  function receiveMessage(event: MessageEvent<unknown>) {
    if (isDisposed() || peers.current.get(id) !== peer) return;
    const message = readChannelMessage(event.data);
    if (!message) return;
    switch (message.type) {
      case "playback-preferences":
        applyRequestedPreferences(peer, message);
        return;
      case "playback-applied":
        if (id === roomRef.current?.presenterId) onPlaybackApplied(message);
        return;
      case "media":
        peer.remoteScreen = message.screen;
        peer.remoteMic = message.mic;
        publishStreams(id, peer);
    }
  }
  return (channel: RTCDataChannel) => {
    peer.channel = channel;
    channel.onopen = announce;
    channel.onmessage = receiveMessage;
  };
}
