"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import type { RoomState } from "../../../shared/protocol";
import {
  DEFAULT_SCREEN_FRAME_RATE,
  DEFAULT_SCREEN_PRIORITY,
  DEFAULT_SCREEN_QUALITY,
  type ScreenFrameRate,
  type ScreenPriority,
  type ScreenQuality,
} from "../media-quality";
import type { ChannelMessage } from "./channel-message";
import type { Peer } from "./types";
const PLAYBACK_ACK_TIMEOUT_MS = 8000;

type Options = {
  presenterId: string | null | undefined;
  roomRef: RefObject<RoomState | null>;
  peers: RefObject<Map<string, Peer>>;
  broadcastRef: RefObject<() => void>;
};
export function usePlaybackPreferences({
  presenterId,
  roomRef,
  peers,
  broadcastRef,
}: Options) {
  const broadcast = useCallback(() => broadcastRef.current(), [broadcastRef]);
  const [quality, setQualityState] = useState<ScreenQuality>(
    DEFAULT_SCREEN_QUALITY,
  );
  const qualityRef = useRef<ScreenQuality>(DEFAULT_SCREEN_QUALITY);
  const [frameRate, setFrameRateState] = useState<ScreenFrameRate>(
    DEFAULT_SCREEN_FRAME_RATE,
  );
  const frameRateRef = useRef<ScreenFrameRate>(DEFAULT_SCREEN_FRAME_RATE);
  const [priority, setPriorityState] = useState<ScreenPriority>(
    DEFAULT_SCREEN_PRIORITY,
  );
  const priorityRef = useRef<ScreenPriority>(DEFAULT_SCREEN_PRIORITY);
  const [qualityNotice, setQualityNotice] = useState<string | null>(null);
  const [qualityChanging, setQualityChanging] = useState(false);
  const preferenceVersion = useRef(0);
  const preferenceTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  // A viewer changes only their request. Capture and other peers are untouched.
  const changeScreenOptions = useCallback(
    async (
      next: ScreenQuality,
      nextRate: ScreenFrameRate,
      nextPriority: ScreenPriority,
    ) => {
      qualityRef.current = next;
      frameRateRef.current = nextRate;
      priorityRef.current = nextPriority;
      setQualityState(next);
      setFrameRateState(nextRate);
      setPriorityState(nextPriority);
      preferenceVersion.current++;
      clearTimeout(preferenceTimer.current);
      setQualityNotice(null);
      const presenter = roomRef.current?.presenterId;
      const peer = presenter ? peers.current.get(presenter) : undefined;
      if (peer?.channel?.readyState !== "open") {
        setQualityChanging(false);
        setQualityNotice(
          "A escolha será aplicada quando a transmissão conectar.",
        );
        broadcast();
        return;
      }
      setQualityChanging(true);
      broadcast();
      preferenceTimer.current = setTimeout(() => {
        setQualityChanging(false);
        setQualityNotice(
          "Não foi possível confirmar o ajuste. Tente novamente ou reconecte a mídia.",
        );
      }, PLAYBACK_ACK_TIMEOUT_MS);
    },
    [broadcast],
  );
  const setQuality = useCallback(
    (next: ScreenQuality) =>
      changeScreenOptions(next, frameRateRef.current, priorityRef.current),
    [changeScreenOptions],
  );
  const setFrameRate = useCallback(
    (next: ScreenFrameRate) =>
      changeScreenOptions(qualityRef.current, next, priorityRef.current),
    [changeScreenOptions],
  );
  const setPriority = useCallback(
    (next: ScreenPriority) =>
      changeScreenOptions(qualityRef.current, frameRateRef.current, next),
    [changeScreenOptions],
  );
  const retryQuality = useCallback(
    () =>
      changeScreenOptions(
        qualityRef.current,
        frameRateRef.current,
        priorityRef.current,
      ),
    [changeScreenOptions],
  );
  useEffect(() => {
    clearTimeout(preferenceTimer.current);
    setQualityChanging(false);
    setQualityNotice(null);
    broadcast();
    return () => clearTimeout(preferenceTimer.current);
  }, [presenterId, broadcast]);

  function acknowledge(
    message: Extract<ChannelMessage, { type: "playback-applied" }>,
  ) {
    if (message.version !== preferenceVersion.current) return;
    clearTimeout(preferenceTimer.current);
    setQualityChanging(false);
    setQualityNotice(
      message.status === "applied"
        ? null
        : "O navegador de quem apresenta não conseguiu aplicar esse ajuste.",
    );
  }
  return {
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
    acknowledge,
    setQuality,
    setFrameRate,
    setPriority,
    retryQuality,
  };
}
