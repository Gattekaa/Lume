"use client";
import { useCallback, useRef, useState, type RefObject } from "react";
import type { RoomState } from "../../../shared/protocol";
import { request } from "../api";
import { applyScreenConstraints, setScreenContentHint } from "../media-quality";
import { screenCaptureOptions } from "../screen-capture";
import { friendly } from "./errors";
import type { RoomSocket, VideoMetrics } from "./types";
type Options = {
  selfId: string;
  socketRef: RefObject<RoomSocket | null>;
  roomRef: RefObject<RoomState | null>;
  screenRef: RefObject<MediaStream | null>;
  epoch: RefObject<number>;
  refreshTracks: () => void;
  setError: (value: string | null) => void;
  setCaptureMetrics: (value: VideoMetrics | null) => void;
  setQualityLimitation: (value: string | null) => void;
  setQualityNotice: (value: string | null) => void;
};
export function useScreenShare({
  selfId,
  socketRef,
  roomRef,
  screenRef,
  epoch,
  refreshTracks,
  setError,
  setCaptureMetrics,
  setQualityLimitation,
  setQualityNotice,
}: Options) {
  const [localScreen, setLocalScreen] = useState<MediaStream | null>(null);
  const [captureHasAudio, setCaptureHasAudio] = useState(false);
  const busyScreen = useRef(false);
  const stopScreen = useCallback(() => {
    const stream = screenRef.current;
    screenRef.current = null;
    stream?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    setLocalScreen(null);
    setCaptureHasAudio(false);
    setCaptureMetrics(null);
    setQualityLimitation(null);
    refreshTracks();
    if (stream && roomRef.current?.presenterId === selfId)
      socketRef.current?.emit("present:stop", () => {});
  }, [selfId, refreshTracks]);
  const startScreen = useCallback(async () => {
    if (busyScreen.current || screenRef.current) return;
    const snapshot = roomRef.current;
    const canClaim =
      snapshot?.participants.some(
        (p) => p.id === selfId && p.role === "owner",
      ) && !snapshot.presenterId;
    const previouslyGranted = snapshot?.presenterId === selfId;
    let hasGrant = previouslyGranted;
    if (!hasGrant && !canClaim) {
      setError("Solicite e receba permissão para apresentar primeiro.");
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      setError(
        "Este navegador não permite compartilhar a tela. Você pode continuar no chat e usar as funções compatíveis.",
      );
      if (hasGrant) socketRef.current?.emit("present:stop", () => {});
      return;
    }
    busyScreen.current = true;
    const version = epoch.current;
    let captured: MediaStream | undefined;
    try {
      setError(null);
      // Open the native picker in the click's activation, before any network await.
      captured = await navigator.mediaDevices.getDisplayMedia(
        screenCaptureOptions(),
      );
      if (version !== epoch.current) {
        captured.getTracks().forEach((t) => t.stop());
        return;
      }
      if (!hasGrant) {
        const connection = socketRef.current;
        if (!connection?.connected)
          throw new Error("Reconecte à sala antes de apresentar.");
        // The server still decides who may present. No track is sent before this ACK.
        await request((done) =>
          connection.emit("present:grant", { participantId: selfId }, done),
        );
        hasGrant = true;
      } else if (roomRef.current?.presenterId !== selfId) {
        hasGrant = false;
        throw new Error("A permissão para apresentar foi encerrada.");
      }
      if (version !== epoch.current) {
        captured.getTracks().forEach((t) => t.stop());
        if (hasGrant) socketRef.current?.emit("present:stop", () => {});
        return;
      }
      const videoTrack = captured.getVideoTracks()[0];
      if (!videoTrack || videoTrack.readyState !== "live")
        throw new Error("A captura foi encerrada. Escolha uma tela novamente.");
      const nativeConfirmed = await applyScreenConstraints(videoTrack);
      const currentRoom = roomRef.current;
      // An owner can receive the claim ACK before its room broadcast arrives.
      // An existing guest grant, however, must still be present after capture.
      const grantRevoked = previouslyGranted
        ? currentRoom?.presenterId !== selfId
        : !!currentRoom?.presenterId && currentRoom.presenterId !== selfId;
      if (version !== epoch.current || currentRoom?.closed || grantRevoked) {
        captured.getTracks().forEach((t) => t.stop());
        return;
      }
      setScreenContentHint(videoTrack, "detail");
      const settings = videoTrack.getSettings();
      if (settings.width && settings.height)
        setCaptureMetrics({
          width: settings.width,
          height: settings.height,
          fps: settings.frameRate,
        });
      setQualityNotice(
        nativeConfirmed
          ? null
          : "Este navegador não confirmou a captura na resolução original. A nitidez pode ficar limitada.",
      );
      screenRef.current = captured;
      setLocalScreen(captured);
      setCaptureHasAudio(captured.getAudioTracks().length > 0);
      videoTrack.onended = stopScreen;
      refreshTracks();
      if (!captured.getAudioTracks().length)
        setError(
          "Esta origem foi compartilhada sem áudio. Para enviar somente o som do conteúdo, escolha uma aba e ative o áudio no seletor.",
        );
    } catch (cause) {
      captured?.getTracks().forEach((t) => t.stop());
      if (version === epoch.current) setError(friendly(cause));
      if (hasGrant) socketRef.current?.emit("present:stop", () => {});
    } finally {
      busyScreen.current = false;
    }
  }, [selfId, refreshTracks, stopScreen]);

  return { localScreen, captureHasAudio, startScreen, stopScreen };
}
