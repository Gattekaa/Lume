import type { Socket } from "socket.io-client";
import type { ClientEvents, ServerEvents } from "../../../shared/protocol";
export type RoomSocket = Socket<ServerEvents, ClientEvents>;
