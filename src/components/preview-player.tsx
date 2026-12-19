"use client";
import { useRef, useState } from "react";
import { Play, Pause, ArrowsOut } from "@phosphor-icons/react";
/** An actual local video, not a simulated room or fabricated participant state. */
export function PreviewPlayer() {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false),
    [progress, setProgress] = useState(0),
    [error, setError] = useState("");
  async function toggle() {
    const v = video.current;
    if (!v) return;
    try {
      if (v.paused) await v.play();
      else v.pause();
    } catch {
      setError("Não foi possível reproduzir o vídeo.");
    }
  }
  return (
    <figure className="overflow-hidden rounded-lg border border-line bg-[#0e1012]">
      <div className="flex h-11 items-center justify-between border-b border-line px-4 text-xs text-muted">
        <span>Um arquivo. O mesmo momento.</span>
        <span>Vídeo de demonstração</span>
      </div>
      <div className="relative">
        <video
          ref={video}
          src="/test-pattern.webm"
          poster="/test-pattern-poster.jpg"
          preload="metadata"
          playsInline
          muted
          className="aspect-video w-full object-cover"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime)}
        />
        {!playing && (
          <button
            onClick={() => void toggle()}
            aria-label="Reproduzir demonstração"
            className="absolute inset-0 flex items-center justify-center bg-canvas/5"
          >
            <span className="flex size-14 items-center justify-center rounded-full border border-white/25 bg-canvas/80 text-fg">
              <Play size={22} weight="fill" />
            </span>
          </button>
        )}
      </div>
      <div className="flex h-14 items-center gap-3 border-t border-line px-3">
        <button
          className="flex size-10 items-center justify-center rounded text-fg hover:bg-panel"
          aria-label={
            playing ? "Pausar demonstração" : "Reproduzir demonstração"
          }
          onClick={() => void toggle()}
        >
          {playing ? (
            <Pause size={17} weight="fill" />
          ) : (
            <Play size={17} weight="fill" />
          )}
        </button>
        <span className="w-11 text-xs tabular-nums text-muted">
          00:{String(Math.floor(progress)).padStart(2, "0")}
        </span>
        <div className="flex-1 text-xs text-muted">
          {error || "Conheça o player antes de criar sua sala."}
        </div>
        <button
          className="flex size-10 items-center justify-center rounded text-muted hover:bg-panel hover:text-fg"
          aria-label="Demonstração em tela cheia"
          onClick={() =>
            void video.current
              ?.requestFullscreen()
              .catch(() => setError("Tela cheia indisponível."))
          }
        >
          <ArrowsOut size={18} />
        </button>
      </div>
    </figure>
  );
}
