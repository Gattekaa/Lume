"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";

type PresentationMode = "inline" | "picture-in-picture" | "fullscreen";
type PresentationVideo = HTMLVideoElement & {
  webkitPresentationMode?: PresentationMode;
  webkitSupportsPresentationMode?: (mode: PresentationMode) => boolean;
  webkitSetPresentationMode?: (mode: PresentationMode) => void;
};

function pictureInPictureMethod(video: PresentationVideo) {
  if (
    document.pictureInPictureEnabled &&
    typeof video.requestPictureInPicture === "function" &&
    !video.disablePictureInPicture
  ) {
    return "standard";
  }
  if (
    video.webkitSupportsPresentationMode?.("picture-in-picture") &&
    typeof video.webkitSetPresentationMode === "function"
  ) {
    return "webkit";
  }
  return null;
}

function isFloating(video: PresentationVideo) {
  return (
    document.pictureInPictureElement === video ||
    video.webkitPresentationMode === "picture-in-picture"
  );
}

/** Native video PiP keeps the existing media element and its stream intact. */
export function usePictureInPicture(target: RefObject<HTMLVideoElement | null>) {
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState(false);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const busy = useRef(false);
  const mounted = useRef(false);

  useEffect(() => {
    const video = target.current as PresentationVideo | null;
    if (!video) return;
    mounted.current = true;
    const update = () => {
      setSupported(!!pictureInPictureMethod(video));
      setActive(isFloating(video));
      setReady(video.readyState >= video.HAVE_METADATA && video.videoWidth > 0);
    };
    const changed = () => {
      update();
      setError("");
    };
    const mediaEvents = ["loadedmetadata", "loadeddata", "emptied", "resize"];
    const modeEvents = [
      "enterpictureinpicture",
      "leavepictureinpicture",
      "webkitpresentationmodechanged",
    ];
    for (const event of mediaEvents) video.addEventListener(event, update);
    for (const event of modeEvents) video.addEventListener(event, changed);
    update();
    return () => {
      mounted.current = false;
      for (const event of mediaEvents) video.removeEventListener(event, update);
      for (const event of modeEvents) video.removeEventListener(event, changed);
      if (document.pictureInPictureElement === video)
        void document.exitPictureInPicture().catch(() => {});
      else if (video.webkitPresentationMode === "picture-in-picture") {
        try {
          video.webkitSetPresentationMode?.("inline");
        } catch {
          /* The browser may already have closed the floating window. */
        }
      }
    };
  }, [target]);

  const toggle = useCallback(async () => {
    const video = target.current as PresentationVideo | null;
    if (!video || busy.current) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      if (document.pictureInPictureElement === video)
        await document.exitPictureInPicture();
      else if (video.webkitPresentationMode === "picture-in-picture")
        video.webkitSetPresentationMode?.("inline");
      else {
        const method = pictureInPictureMethod(video);
        if (!method) throw new Error("Picture-in-Picture unavailable");
        if (method === "standard") await video.requestPictureInPicture();
        else video.webkitSetPresentationMode?.("picture-in-picture");
      }
      if (mounted.current) setActive(isFloating(video));
    } catch {
      if (mounted.current)
        setError("Não foi possível abrir o Picture-in-Picture. Tente novamente.");
    } finally {
      busy.current = false;
      if (mounted.current) setPending(false);
    }
  }, [target]);

  return { supported, active, ready, pending, error, toggle };
}
