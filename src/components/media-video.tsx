"use client";
import { useEffect, useRef, useState } from "react";
import { SpeakerHigh, Play } from "@phosphor-icons/react";
import { PlayerControls, type PlayerActions } from "./player-controls";
import { usePictureInPicture } from "@/lib/picture-in-picture";
import { usePlaybackStream } from "@/lib/media/use-playback-stream";

export function MediaVideo({
  stream,
  local = false,
  controls,
}: {
  stream: MediaStream | null | undefined;
  local?: boolean;
  controls: PlayerActions;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const { stream: playback, revision } = usePlaybackStream(video, stream);
  const pictureInPicture = usePictureInPicture(video);
  const retry = useRef<() => void>(() => {}),
    preference = useRef({ volume: 1, muted: false });
  const [volume, setVolume] = useState(1),
    [muted, setMuted] = useState(false),
    [hasSound, setHasSound] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false),
    [playbackFailed, setPlaybackFailed] = useState(false);
  useEffect(() => {
    const element = video.current;
    if (!element || !playback) return;
    let disposed = false,
      attempt = 0;
    setAudioBlocked(false);
    setPlaybackFailed(false);
    const hasAudio = () =>
      !local &&
      playback.getAudioTracks().some((track) => track.readyState === "live");
    const play = async () => {
      const current = ++attempt;
      const active = () => !disposed && current === attempt;
      setHasSound(hasAudio());
      element.volume = preference.current.volume;
      element.muted =
        !hasAudio() ||
        preference.current.muted ||
        preference.current.volume === 0;
      try {
        await element.play();
        if (active()) {
          setAudioBlocked(false);
          setPlaybackFailed(false);
        }
      } catch (cause) {
        if (
          !active() ||
          (cause instanceof DOMException && cause.name === "AbortError")
        )
          return;
        if (
          cause instanceof DOMException &&
          cause.name === "NotAllowedError" &&
          hasAudio()
        ) {
          element.muted = true;
          try {
            await element.play();
            if (active()) {
              setAudioBlocked(true);
              setPlaybackFailed(false);
            }
          } catch (error) {
            if (
              active() &&
              !(error instanceof DOMException && error.name === "AbortError")
            )
              setPlaybackFailed(true);
          }
        } else setPlaybackFailed(true);
      }
    };
    const start = () => {
      void play();
    };
    const playing = () => {
      if (!disposed) setPlaybackFailed(false);
    };
    retry.current = start;
    playback.addEventListener("addtrack", start);
    playback.addEventListener("removetrack", start);
    element.addEventListener("playing", playing);
    const tracks = playback.getTracks();
    for (const track of tracks) track.addEventListener("unmute", start);
    start();
    return () => {
      disposed = true;
      attempt++;
      retry.current = () => {};
      playback.removeEventListener("addtrack", start);
      playback.removeEventListener("removetrack", start);
      element.removeEventListener("playing", playing);
      for (const track of tracks) track.removeEventListener("unmute", start);
    };
  }, [playback, revision, local]);
  function changeVolume(value: number) {
    preference.current = { volume: value, muted: value === 0 };
    setVolume(value);
    setMuted(value === 0);
    retry.current();
  }
  function toggleMute() {
    const next = !(muted || audioBlocked || volume === 0);
    const level = volume || 1;
    preference.current = { volume: level, muted: next };
    setVolume(level);
    setMuted(next);
    retry.current();
  }
  return (
    <div className="relative h-full w-full">
      <video
        ref={video}
        autoPlay
        playsInline
        muted={local}
        className="h-full w-full object-contain"
      />
      {(audioBlocked || playbackFailed) && (
        <div className="absolute bottom-20 left-4 right-4 flex flex-wrap items-center gap-3">
          <button
            className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line bg-panel/95 px-3 py-2 text-sm text-fg hover:bg-line"
            onClick={() => retry.current()}
          >
            {playbackFailed ? <Play size={17} /> : <SpeakerHigh size={17} />}{" "}
            {playbackFailed ? "Tentar reproduzir" : "Ativar áudio"}
          </button>
          <span
            role="status"
            className="rounded bg-canvas/90 px-2 py-1 text-xs text-muted"
          >
            {playbackFailed
              ? "Não foi possível reproduzir a transmissão."
              : "O navegador bloqueou o áudio automático."}
          </span>
        </div>
      )}
      {pictureInPicture.error && (
        <p
          role="status"
          className="absolute left-4 right-4 top-4 rounded-md border border-line bg-canvas/95 px-3 py-2 text-sm text-fg"
        >
          {pictureInPicture.error}
        </p>
      )}
      <PlayerControls
        actions={controls}
        pictureInPicture={
          pictureInPicture.supported && playback
            ? {
                active: pictureInPicture.active,
                disabled: !pictureInPicture.ready || pictureInPicture.pending,
                onToggle: () => void pictureInPicture.toggle(),
              }
            : undefined
        }
        volume={volume}
        muted={muted || audioBlocked || volume === 0}
        audioDisabled={!hasSound}
        onVolume={local || !playback ? undefined : changeVolume}
        onMute={toggleMute}
      />
    </div>
  );
}
