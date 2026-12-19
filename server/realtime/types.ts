import type { Server, Socket } from "socket.io";
import type { ClientEvents, ServerEvents } from "../../shared/protocol.js";
export type RoomServer = Server<ClientEvents, ServerEvents>;
export type RoomSocket = Socket<ClientEvents, ServerEvents>;
