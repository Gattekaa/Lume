"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
type OrientationControl = ScreenOrientation & {
  lock?: (orientation: "landscape") => Promise<void>;
};
/** Fullscreen keeps media, overlay chat and menus in the same mounted subtree. */
export function useRoomFullscreen<T extends HTMLElement>(
  target: RefObject<T | null>,
) {
  const [native, setNative] = useState(false),
    [fallback, setFallback] = useState(false),
    [supported, setSupported] = useState(false),
    [error, setError] = useState("");
  const [portraitMobile, setPortraitMobile] = useState(false);
  const ownsLock = useRef(false),
    generation = useRef(0);
  const release = useCallback(() => {
    generation.current++;
    if (ownsLock.current) {
      screen.orientation?.unlock();
      ownsLock.current = false;
    }
  }, []);
  useEffect(() => {
    setSupported(
      !!document.fullscreenEnabled &&
        typeof target.current?.requestFullscreen === "function",
    );
    const changed = () => {
      const active = document.fullscreenElement === target.current;
      setNative(active);
      if (active) setFallback(false);
      else release();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) {
        setFallback(false);
        release();
      }
    };
    const resized = () =>
      setPortraitMobile(
        matchMedia("(pointer: coarse)").matches && innerHeight > innerWidth,
      );
    resized();
    window.addEventListener("resize", resized);
    screen.orientation?.addEventListener("change", resized);
    document.addEventListener("fullscreenchange", changed);
    document.addEventListener("keydown", escape);
    return () => {
      release();
      window.removeEventListener("resize", resized);
      screen.orientation?.removeEventListener("change", resized);
      document.removeEventListener("fullscreenchange", changed);
      document.removeEventListener("keydown", escape);
    };
  }, [target, release]);
  useEffect(() => {
    if (!fallback) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [fallback]);
  const toggle = useCallback(async () => {
    setError("");
    if (document.fullscreenElement === target.current) {
      release();
      try {
        await document.exitFullscreen();
      } catch {
        setError("Não foi possível sair da tela cheia. Tente novamente.");
      }
      return;
    }
    if (fallback) {
      setFallback(false);
      release();
      return;
    }
    if (!supported) {
      setFallback(true);
      return;
    }
    try {
      await target.current?.requestFullscreen();
    } catch {
      setFallback(true);
      return;
    }
    if (!matchMedia("(pointer: coarse)").matches) return;
    const orientation = screen.orientation as OrientationControl | undefined;
    if (!orientation?.lock) return;
    const attempt = ++generation.current;
    try {
      await orientation.lock("landscape");
      if (
        attempt === generation.current &&
        document.fullscreenElement === target.current
      )
        ownsLock.current = true;
      else orientation.unlock();
    } catch {
      /* Visual landscape remains available when the browser refuses the lock. */
    }
  }, [fallback, supported, target, release]);
  return {
    expanded: native || fallback,
    native,
    fallback,
    supported,
    error,
    rotated: (native || fallback) && portraitMobile,
    toggle,
  };
}
