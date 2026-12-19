import type { RefObject } from "react";
import { configureScreenSender, setScreenContentHint } from "../media-quality";
import type { Peer } from "./types";
type Sources = {
  screenRef: RefObject<MediaStream | null>;
  screenWire: RefObject<MediaStream | null>;
  micRef: RefObject<MediaStream | null>;
  micWire: RefObject<MediaStream | null>;
};
export function bindPeerSenders(
  id: string,
  peer: Peer,
  sources: Sources,
  enqueue: (id: string, peer: Peer, operation: () => Promise<void>) => void,
  isCurrent: () => boolean,
  announce: () => void,
) {
  const { screenRef, screenWire, micRef, micWire } = sources;
  const pc = peer.pc;
  peer.syncTracks = () =>
    enqueue(id, peer, async () => {
      const desired = [
        {
          role: "screen-video",
          track: screenRef.current?.getVideoTracks()[0],
          stream: screenWire.current,
        },
        {
          role: "screen-audio",
          track: screenRef.current?.getAudioTracks()[0],
          stream: screenWire.current,
        },
        {
          role: "mic",
          track: micRef.current?.getAudioTracks()[0],
          stream: micWire.current,
        },
      ];
      for (const { role, track, stream } of desired) {
        const sender = peer.senders.get(role);
        if (role === "screen-video") {
          if (peer.screenSource !== (track ?? null)) {
            peer.appliedPreferenceVersion = -1;
            const clone = track?.clone() ?? null;
            const previous = sender?.track;
            if (clone) setScreenContentHint(clone, peer.requested.priority);
            try {
              if (sender) await sender.replaceTrack(clone);
              else if (clone && stream)
                peer.senders.set(role, pc.addTrack(clone, stream));
            } catch (cause) {
              clone?.stop();
              if (!isCurrent() || pc.signalingState === "closed")
                previous?.stop();
              throw cause;
            }
            if (!isCurrent() || pc.signalingState === "closed") {
              clone?.stop();
              previous?.stop();
              return;
            }
            previous?.stop();
            peer.screenSource = track ?? null;
          }
        } else if (sender) {
          if (sender.track !== (track ?? null))
            await sender.replaceTrack(track ?? null);
        } else if (track && stream)
          peer.senders.set(role, pc.addTrack(track, stream));
      }
      const video = peer.senders.get("screen-video");
      if (video?.track) {
        const { quality, frameRate, priority } = peer.requested;
        const version = peer.preferenceVersion;
        setScreenContentHint(video.track, priority);
        const result = await configureScreenSender(
          video,
          quality,
          frameRate,
          priority,
          screenRef.current?.getVideoTracks()[0]?.getSettings(),
        );
        if (
          result !== "deferred" &&
          version >= 0 &&
          peer.preferenceVersion === version &&
          peer.channel?.readyState === "open"
        ) {
          peer.appliedPreferenceVersion = result === "applied" ? version : -1;
          peer.channel.send(
            JSON.stringify({
              type: "playback-applied",
              version,
              status: result === "applied" ? "applied" : "unsupported",
            }),
          );
        }
      }
      announce();
    });
}
