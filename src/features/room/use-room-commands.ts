"use client";

import { useEffect, useState } from "react";
import { forget, readable, request } from "@/lib/api";
import type { RoomSocket } from "./types";

type Options = {
  roomId: string;
  socket: RoomSocket | null;
  isOwner: boolean;
  canPresent: boolean;
  hasRequested: boolean;
  startScreen: () => Promise<void>;
  onInviteChanged: (invite: string) => void;
  onError: (message: string) => void;
  onLeave: () => void;
};

/** Network commands own their validation, pending state and public failures. */
export function useRoomCommands(options: Options) {
  const [pendingCount, setPendingCount] = useState(0);
  const [presentationRequested, setPresentationRequested] = useState(false);

  useEffect(() => {
    setPresentationRequested(false);
  }, [options.roomId, options.socket?.id]);

  useEffect(() => {
    if (options.canPresent || options.hasRequested)
      setPresentationRequested(false);
  }, [options.canPresent, options.hasRequested, presentationRequested]);

  async function execute(operation: () => Promise<unknown>) {
    setPendingCount((count) => count + 1);
    options.onError("");
    try {
      // Invoke immediately: opening a screen picker requires the click activation.
      await operation();
    } catch (error) {
      options.onError(readable(error));
    } finally {
      setPendingCount((count) => count - 1);
    }
  }

  function requireConnection() {
    if (!options.socket?.connected) {
      throw new Error("Reconecte à sala antes de continuar.");
    }
    return options.socket;
  }

  function present() {
    void execute(async () => {
      if (options.canPresent) return options.startScreen();
      const connection = requireConnection();
      await request((done) => connection.emit("present:request", done));
      setPresentationRequested(true);
    });
  }

  function leave() {
    if (
      options.isOwner &&
      !confirm("Sair encerrará a sala para todos. Continuar?")
    )
      return;
    void execute(async () => {
      const connection = requireConnection();
      await request((done) => connection.emit("room:leave", done));
      forget(options.roomId);
      options.onLeave();
    });
  }

  function rotateInvite() {
    void execute(async () => {
      const connection = requireConnection();
      const result = await request<{ invite: string }>((done) =>
        connection.emit("invite:rotate", done),
      );
      sessionStorage.setItem(`entre:invite:${options.roomId}`, result.invite);
      options.onInviteChanged(result.invite);
    });
  }

  function closeRoom() {
    if (
      !confirm("Encerrar a sala para todos? Esta ação não pode ser desfeita.")
    )
      return;
    void execute(() => {
      const connection = requireConnection();
      return request((done) => connection.emit("room:close", done));
    });
  }

  function stopPresentation() {
    void execute(() => {
      const connection = requireConnection();
      return request((done) => connection.emit("present:stop", done));
    });
  }

  function grantPresentation(participantId: string) {
    void execute(() => {
      const connection = requireConnection();
      return request((done) =>
        connection.emit("present:grant", { participantId }, done),
      );
    });
  }

  function removeParticipant(participantId: string) {
    void execute(() => {
      const connection = requireConnection();
      return request((done) =>
        connection.emit("member:remove", { participantId }, done),
      );
    });
  }

  return {
    busy: pendingCount > 0,
    presentationRequested,
    present,
    leave,
    rotateInvite,
    closeRoom,
    stopPresentation,
    grantPresentation,
    removeParticipant,
  };
}
