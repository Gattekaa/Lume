export const screenProfiles = {
  auto: {
    label: "Automático",
    width: null,
    height: null,
    maxBitrate: 24_000_000,
    description: "Adapta à conexão de quem está assistindo.",
  },
  original: {
    label: "Original",
    width: null,
    height: null,
    maxBitrate: 24_000_000,
    description: "Usa a resolução da fonte. O envio se adapta à conexão.",
  },
  economy: {
    label: "720p · Economia",
    width: 1280,
    height: 720,
    maxBitrate: 2_500_000,
    description: "Menor consumo de upload.",
  },
  high: {
    label: "1080p · Alta qualidade",
    width: 1920,
    height: 1080,
    maxBitrate: 8_000_000,
    description: "Boa definição com menor processamento que Original.",
  },
  detail: {
    label: "1440p · Alta definição",
    width: 2560,
    height: 1440,
    maxBitrate: 14_000_000,
    description: "Mais definição para telas de alta resolução.",
  },
} as const;
export type ScreenQuality = keyof typeof screenProfiles;
export const screenFrameRates = [
  { value: "auto", label: "Automático" },
  { value: "30", label: "30 FPS" },
  { value: "60", label: "60 FPS" },
] as const;
export type ScreenFrameRate = (typeof screenFrameRates)[number]["value"];
export const screenPriorities = [
  { value: "motion", label: "Fluidez" },
  { value: "detail", label: "Nitidez" },
] as const;
export type ScreenPriority = (typeof screenPriorities)[number]["value"];
export const DEFAULT_SCREEN_PRIORITY: ScreenPriority = "motion";
export const DEFAULT_SCREEN_QUALITY: ScreenQuality = "auto";
export const DEFAULT_SCREEN_FRAME_RATE: ScreenFrameRate = "auto";
// resizeMode is implemented by Chromium's display tracks but absent from lib.dom.
type DisplayConstraints = MediaTrackConstraints & {
  resizeMode?: ConstrainDOMString;
};
export interface PlaybackPreferences {
  quality: ScreenQuality;
  frameRate: ScreenFrameRate;
  priority: ScreenPriority;
}
export const DEFAULT_PLAYBACK_PREFERENCES: PlaybackPreferences = {
  quality: DEFAULT_SCREEN_QUALITY,
  frameRate: DEFAULT_SCREEN_FRAME_RATE,
  priority: DEFAULT_SCREEN_PRIORITY,
};
export function readPlaybackPreferences(
  value: unknown,
): PlaybackPreferences | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (
    typeof v.quality !== "string" ||
    !Object.hasOwn(screenProfiles, v.quality) ||
    !screenFrameRates.some((rate) => rate.value === v.frameRate) ||
    !screenPriorities.some((priority) => priority.value === v.priority)
  )
    return null;
  return {
    quality: v.quality as ScreenQuality,
    frameRate: v.frameRate as ScreenFrameRate,
    priority: v.priority as ScreenPriority,
  };
}
/** Capture always requests native pixels, independently of every viewer's preferences. */
export function screenConstraints(): DisplayConstraints {
  return { resizeMode: "none" };
}
export async function applyScreenConstraints(
  track: MediaStreamTrack,
): Promise<boolean> {
  try {
    await track.applyConstraints({
      resizeMode: { exact: "none" },
    } as DisplayConstraints);
  } catch {
    await track.applyConstraints({});
    return false;
  }
  return (
    (track.getSettings() as MediaTrackSettings & { resizeMode?: string })
      .resizeMode === "none"
  );
}
/** Do not classify a whole window containing video as static text. */
export function setScreenContentHint(
  track: MediaStreamTrack,
  priority: ScreenPriority = DEFAULT_SCREEN_PRIORITY,
) {
  try {
    if ("contentHint" in track)
      track.contentHint = priority === "motion" ? "motion" : "text";
  } catch {
    /* Advisory hint: unsupported implementations keep the stream. */
  }
}
/** Only mutates fields allowed by setParameters; preserves rid/SSRC/order/transactionId. */
export async function configureScreenSender(
  sender: RTCRtpSender,
  quality: ScreenQuality,
  frameRate: ScreenFrameRate = DEFAULT_SCREEN_FRAME_RATE,
  priority: ScreenPriority = DEFAULT_SCREEN_PRIORITY,
  source: Pick<
    MediaTrackSettings,
    "width" | "height"
  > = sender.track?.getSettings() ?? {},
): Promise<"applied" | "deferred" | "unsupported"> {
  const profile = screenProfiles[quality];
  const scale =
    profile.width && source.width && source.height
      ? Math.max(
          1,
          source.width / profile.width,
          source.height / profile.height!,
        )
      : 1;
  const bitrate =
    frameRate === "60"
      ? Math.min(profile.maxBitrate * 1.5, 24_000_000)
      : profile.maxBitrate;
  function update(params: RTCRtpSendParameters) {
    for (const encoding of params.encodings) {
      encoding.maxBitrate = bitrate;
      if (frameRate === "auto") delete encoding.maxFramerate;
      else encoding.maxFramerate = Number(frameRate);
      encoding.scaleResolutionDownBy = scale;
    }
  }
  const params = sender.getParameters();
  if (!params.encodings?.length) return "deferred"; // Retry once SDP has negotiated the sender.
  update(params);
  // Allow spatial adaptation first instead of freezing motion to preserve every pixel.
  params.degradationPreference =
    priority === "motion" ? "maintain-framerate" : "maintain-resolution";
  try {
    await sender.setParameters(params);
    return "applied";
  } catch {
    const fallback = sender.getParameters();
    if (!fallback.encodings?.length) return "deferred";
    update(fallback);
    delete fallback.degradationPreference;
    try {
      await sender.setParameters(fallback);
      return "applied";
    } catch {
      return "unsupported";
    }
  }
}
