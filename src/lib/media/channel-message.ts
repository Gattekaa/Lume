import {
  readPlaybackPreferences,
  type PlaybackPreferences,
} from "../media-quality";

const MAX_CHANNEL_MESSAGE_LENGTH = 1000;
const MAX_PREFERENCE_VERSION = 1_000_000_000;

export type ChannelMessage =
  | { type: "media-ready" }
  | { type: "media"; screen: string | null; mic: string | null }
  | {
      type: "playback-preferences";
      version: number;
      preferences: PlaybackPreferences;
    }
  | {
      type: "playback-applied";
      version: number;
      status: "applied" | "unsupported";
    };

function isPreferenceVersion(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_PREFERENCE_VERSION
  );
}

/** Peer input is untrusted even though the data channel is encrypted. */
export function readChannelMessage(payload: unknown): ChannelMessage | null {
  if (
    typeof payload !== "string" ||
    payload.length > MAX_CHANNEL_MESSAGE_LENGTH
  )
    return null;
  let value: unknown;
  try {
    value = JSON.parse(payload);
  } catch {
    return null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const message = value as Record<string, unknown>;

  if (message.type === "media-ready") return { type: "media-ready" };
  if (message.type === "media") {
    return {
      type: "media",
      screen: typeof message.screen === "string" ? message.screen : null,
      mic: typeof message.mic === "string" ? message.mic : null,
    };
  }
  if (!isPreferenceVersion(message.version)) return null;
  if (
    message.type === "playback-applied" &&
    (message.status === "applied" || message.status === "unsupported")
  ) {
    return {
      type: "playback-applied",
      version: message.version,
      status: message.status,
    };
  }
  if (message.type === "playback-preferences") {
    const preferences = readPlaybackPreferences(message.preferences);
    if (preferences)
      return {
        type: "playback-preferences",
        version: message.version,
        preferences,
      };
  }
  return null;
}
