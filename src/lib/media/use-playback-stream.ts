"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

type Playback = { stream: MediaStream | null; revision: number };

/** A transport can be replaced without replacing the stream attached to PiP. */
export function usePlaybackStream(
  target: RefObject<HTMLVideoElement | null>,
  source: MediaStream | null | undefined,
) {
  const output = useRef<MediaStream | null>(null);
  const [playback, setPlayback] = useState<Playback>({ stream: null, revision: 0 });

  useEffect(() => {
    const video = target.current;
    return () => {
      if (video) video.srcObject = null;
      output.current = null;
    };
  }, [target]);

  useEffect(() => {
    const video = target.current;
    // Missing media during reconnection keeps the last frame and native PiP.
    // Ending the presentation unmounts this player and releases its binding.
    if (!video || !source) return;
    const stream = (output.current ??= new MediaStream());
    const synchronize = () => {
      const wanted = source.getTracks();
      let changed = false;
      // Add replacements first so a live stream never becomes empty mid-swap.
      for (const track of wanted) {
        if (stream.getTracks().includes(track)) continue;
        stream.addTrack(track);
        changed = true;
      }
      for (const track of stream.getTracks()) {
        if (wanted.includes(track)) continue;
        stream.removeTrack(track);
        changed = true;
      }
      if (video.srcObject !== stream) {
        video.srcObject = stream;
        changed = true;
      }
      if (changed)
        setPlayback((previous) => ({ stream, revision: previous.revision + 1 }));
    };
    synchronize();
    source.addEventListener("addtrack", synchronize);
    source.addEventListener("removetrack", synchronize);
    return () => {
      source.removeEventListener("addtrack", synchronize);
      source.removeEventListener("removetrack", synchronize);
    };
  }, [target, source]);

  return playback;
}
