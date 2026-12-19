export { API, SOCKET, ApiError, api } from "./api/http-client";
export { request } from "./api/socket-request";
export {
  remember,
  recalled,
  forget,
  recallJoinedInvite,
  rememberJoinedInvite,
} from "./api/room-storage";

export const readable = (error: unknown): string =>
  error instanceof Error ? error.message : "Algo deu errado. Tente novamente.";
