"use client";
import { SOCKET, forget, readable, remember, request } from "@/lib/api";
import { prepareMediaSignals } from "@/lib/media-signals";
import { roomKeys, useRoomAccess, useRoomState } from "@/lib/room-queries";
import { mergeRoomState } from "@/lib/room-state";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import type {
  ClientEvents,
  Message,
  RoomState,
  ServerEvents,
} from "../../../shared/protocol";
export type PendingMessage = {
  clientId: string;
  text: string;
  status: "sending" | "error";
};

export function useRoomSession(id: string, notify: (message: Message) => void) {
  const queryClient = useQueryClient();
  const [removed, setRemoved] = useState(false);
  const access = useRoomAccess(id, !removed);
  const join = access.data ?? null;
  const [room, setRoom] = useRoomState(id);
  const [socket, setSocket] = useState<Socket<
    ServerEvents,
    ClientEvents
  > | null>(null);
  const [status, setStatus] = useState("Conectando");
  const [error, setError] = useState("");
  const [invite, setInvite] = useState("");
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const mediaRoom = useRef<RoomState | null>(null);
  useEffect(() => {
    setInvite(sessionStorage.getItem(`entre:invite:${id}`) || "");
    setRemoved(false);
    mediaRoom.current = null;
  }, [id]);
  useEffect(() => {
    if (!join) return;
    let active = true;
    remember(join);
    const connection: Socket<ServerEvents, ClientEvents> = io(SOCKET.origin, {
      path: SOCKET.path,
      addTrailingSlash: false,
      transports: ["websocket"],
      withCredentials: false,
      autoConnect: false,
      reconnectionDelay: 500,
      reconnectionDelayMax: 8000,
      timeout: 10000,
    });
    prepareMediaSignals(connection);
    setSocket(connection);
    const update = (state: RoomState) => {
      mediaRoom.current = mergeRoomState(mediaRoom.current, state);
      setRoom((previous) => mergeRoomState(previous, state));
    };
    connection.on("connect", () => {
      setStatus("Conectando");
      request<RoomState>((done) =>
        connection.emit("room:join", { roomId: id, token: join.token }, done),
      )
        .then((state) => {
          if (!active) return;
          update(state);
          setStatus("Conectado");
          setError("");
        })
        .catch((cause) => {
          if (!active) return;
          setError(readable(cause));
          setStatus("Falha");
          setRoom((previous) =>
            previous ? { ...previous, closed: true } : previous,
          );
          connection.disconnect();
        });
    });
    connection.on("room:state", (state) => {
      if (active) update(state);
    });
    connection.on("chat:message", (message) => {
      if (!active) return;
      if (message.participantId !== join.participantId) notify(message);
      setRoom((previous) =>
        previous
          ? {
              ...previous,
              messages: [
                ...previous.messages.filter(
                  (storedMessage) => storedMessage.id !== message.id,
                ),
                message,
              ].slice(-100),
            }
          : previous,
      );
      if (message.participantId === join.participantId)
        setPending((previous) =>
          previous.filter(
            (storedMessage) => storedMessage.clientId !== message.clientId,
          ),
        );
    });
    connection.on("watch:state", (watch) => {
      if (active)
        setRoom((previous) =>
          previous && watch.seq > previous.watch.seq
            ? { ...previous, watch }
            : previous,
        );
    });
    connection.on("room:removed", (reason) => {
      if (!active) return;
      forget(id);
      setError(reason);
      setRemoved(true);
      if (mediaRoom.current)
        mediaRoom.current = {
          ...mediaRoom.current,
          closed: true,
          messages: [],
        };
      setRoom((previous) =>
        previous ? { ...previous, closed: true, messages: [] } : previous,
      );
      connection.disconnect();
    });
    connection.on("disconnect", (reason) => {
      if (
        active &&
        reason !== "io client disconnect" &&
        reason !== "io server disconnect"
      )
        setStatus("Reconectando");
    });
    connection.on("connect_error", () => {
      if (active) {
        setStatus("Falha");
        setError(
          "Não foi possível conectar ao serviço da sala. Tente novamente.",
        );
      }
    });
    connection.connect();
    return () => {
      active = false;
      connection.disconnect();
    };
  }, [id, join?.token, join?.participantId, setRoom]);
  useEffect(() => {
    if (removed) {
      queryClient.removeQueries({ queryKey: roomKeys.access(id) });
      queryClient.removeQueries({ queryKey: roomKeys.state(id), exact: true });
    }
  }, [removed, id, queryClient]);

  async function send(clientId: string, value: string) {
    if (!socket) return;
    setPending((previous) => [
      ...previous.filter(
        (pendingMessage) => pendingMessage.clientId !== clientId,
      ),
      { clientId, text: value, status: "sending" },
    ]);
    try {
      const message = await request<Message>((done) =>
        socket.emit("chat:send", { clientId, text: value }, done),
      );
      setRoom((previous) =>
        previous
          ? {
              ...previous,
              messages: [
                ...previous.messages.filter(
                  (storedMessage) => storedMessage.id !== message.id,
                ),
                message,
              ].slice(-100),
            }
          : previous,
      );
      setPending((previous) =>
        previous.filter(
          (pendingMessage) => pendingMessage.clientId !== clientId,
        ),
      );
    } catch {
      setPending((previous) =>
        previous.map((pendingMessage) =>
          pendingMessage.clientId === clientId
            ? { ...pendingMessage, status: "error" }
            : pendingMessage,
        ),
      );
    }
  }

  return {
    access,
    join,
    room,
    mediaRoom,
    socket,
    status,
    removed,
    error,
    setError,
    invite,
    setInvite,
    pending,
    send,
  };
}
