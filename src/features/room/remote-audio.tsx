"use client";
import { useEffect, useRef, useState } from "react";
export function RemoteAudio({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLAudioElement>(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    a.srcObject = stream;
    void a.play().catch(() => setBlocked(true));
    return () => {
      a.srcObject = null;
    };
  }, [stream]);
  return (
    <>
      <audio autoPlay ref={ref} />
      {blocked && (
        <button
          className="rounded-md bg-accent p-2 text-xs text-accent-ink"
          onClick={() => void ref.current?.play().then(() => setBlocked(false))}
        >
          Ouvir participante
        </button>
      )}
    </>
  );
}
