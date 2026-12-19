import { screenConstraints } from "./media-quality";
/** Browser preferences, not proof of the returned audio's scope. */
export function screenCaptureOptions() {
  return {
    video: screenConstraints(),
    audio: { restrictOwnAudio: true } as MediaTrackConstraints & {
      restrictOwnAudio: boolean;
    },
    systemAudio: "exclude" as const,
    windowAudio: "window" as const,
    selfBrowserSurface: "exclude" as const,
  };
}
