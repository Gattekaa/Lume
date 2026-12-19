"use client";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { friendly } from "./errors";
import type { RoomSocket } from "./types";
type Options = {
  socketRef: RefObject<RoomSocket | null>;
  epoch: RefObject<number>;
  refreshTracks: () => void;
  setError: (value: string | null) => void;
  micRef: RefObject<MediaStream | null>;
};
export function useMicrophone({
  socketRef,
  epoch,
  refreshTracks,
  setError,
  micRef,
}: Options) {
  const [mic, setMic] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const busyMic = useRef(false);
  const stopAnalyser = useRef<(() => void) | null>(null);
  useEffect(() => {
    let active = true;
    const mediaDevices = navigator.mediaDevices;
    const update = async () => {
      try {
        const inputs = await mediaDevices?.enumerateDevices();
        if (active)
          setDevices(
            inputs?.filter((device) => device.kind === "audioinput") ?? [],
          );
      } catch {
        /* The system default remains available. */
      }
    };
    void update();
    mediaDevices?.addEventListener("devicechange", update);
    return () => {
      active = false;
      mediaDevices?.removeEventListener("devicechange", update);
    };
  }, []);

  const stopMic = useCallback(() => {
    micRef.current?.getTracks().forEach((track) => track.stop());
    micRef.current = null;
    stopAnalyser.current?.();
    stopAnalyser.current = null;
    setMic(false);
    setSpeaking(false);
    refreshTracks();
    socketRef.current?.emit("media:status", { mic: false, speaking: false });
  }, [refreshTracks]);
  const toggleMic = useCallback(
    async (deviceId?: string, replace = false) => {
      if (busyMic.current) return false;
      if (micRef.current && !deviceId && !replace) {
        stopMic();
        return true;
      }
      busyMic.current = true;
      const version = epoch.current;
      try {
        setError(null);
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error(
            "Microfone indisponível. Use HTTPS ou localhost em um navegador compatível.",
          );
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: deviceId ? { deviceId: { exact: deviceId } } : true,
        });
        if (version !== epoch.current) {
          stream.getTracks().forEach((t) => t.stop());
          return false;
        }
        stopMic();
        micRef.current = stream;
        setMic(true);
        refreshTracks();
        socketRef.current?.emit("media:status", { mic: true, speaking: false });
        stream.getAudioTracks()[0].onended = stopMic;
        setDevices(
          (await navigator.mediaDevices.enumerateDevices()).filter(
            (d) => d.kind === "audioinput",
          ),
        );
        try {
          const context = new AudioContext();
          await context.resume();
          if (version !== epoch.current || micRef.current !== stream) {
            await context.close();
            return false;
          }
          const source = context.createMediaStreamSource(stream);
          const analyser = context.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          const samples = new Uint8Array(analyser.fftSize);
          let wasSpeaking = false;
          const timer = setInterval(() => {
            analyser.getByteTimeDomainData(samples);
            const rms = Math.sqrt(
              samples.reduce((sum, n) => sum + ((n - 128) / 128) ** 2, 0) /
                samples.length,
            );
            const active = rms > 0.025;
            if (active !== wasSpeaking) {
              wasSpeaking = active;
              setSpeaking(active);
              socketRef.current?.emit("media:status", {
                mic: true,
                speaking: active,
              });
            }
          }, 200);
          stopAnalyser.current = () => {
            clearInterval(timer);
            source.disconnect();
            void context.close();
          };
        } catch {
          /* Microphone still works when audio analysis is unavailable. */
        }
        return true;
      } catch (cause) {
        setError(
          cause instanceof DOMException && cause.name === "NotAllowedError"
            ? "O navegador não permitiu usar esse microfone. Verifique a permissão e tente novamente."
            : friendly(cause),
        );
        return false;
      } finally {
        busyMic.current = false;
      }
    },
    [stopMic, refreshTracks],
  );

  return { mic, speaking, devices, stopMic, toggleMic };
}
