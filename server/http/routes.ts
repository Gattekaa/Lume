import { z } from "zod";
import { capabilitySchema, displayNameSchema, uuidSchema } from "../security.js";
import { httpErrorResponse, HttpError, jsonResponse } from "./errors.js";
import { readJson, requestAddress, requireAllowedOrigin } from "./request.js";
import type { HttpServices } from "./services.js";

const createRoomSchema = z.object({
  title: z.string().trim().min(1).max(80).default("Sala privada"),
  name: displayNameSchema.default("Anfitrião"),
});
const joinRoomSchema = z.object({ name: displayNameSchema.optional() });
const resumeRoomSchema = z.object({ token: capabilitySchema });

type Route = (request: Request, parameter?: string) => Promise<unknown>;

export function createHttpHandlers(services: HttpServices) {
  const { db, access, cleanup, enforceRateLimit, origin, cronSecret } =
    services;
  function route(handle: Route, rateLimited = true) {
    return async (request: Request, parameter?: string): Promise<Response> => {
      try {
        requireAllowedOrigin(request, origin);
        if (rateLimited)
          await enforceRateLimit(`http:${requestAddress(request)}`, 120);
        return jsonResponse(await handle(request, parameter));
      } catch (error) {
        return httpErrorResponse(error);
      }
    };
  }
  return {
    health: route(async () => {
      await db.room.findFirst({ select: { id: true } });
      return { ok: true };
    }),
    cleanup: route(async (request) => {
      if (
        !cronSecret ||
        request.headers.get("authorization") !== `Bearer ${cronSecret}`
      )
        throw new HttpError(401, "Não autorizado.");
      await cleanup();
      return { ok: true };
    }, false),
    createRoom: route(async (request) => {
      await enforceRateLimit(`create:${requestAddress(request)}`, 10);
      const input = createRoomSchema.parse(await readJson(request));
      await cleanup();
      return access.createRoom(input);
    }),
    invitation: route(async (_request, invite) => {
      const room = await access.findInvitation(capabilitySchema.parse(invite));
      return { title: room.title };
    }),
    joinRoom: route(async (request, invite) => {
      const input = joinRoomSchema.parse(await readJson(request));
      return access.joinRoom(capabilitySchema.parse(invite), input.name);
    }),
    resumeRoom: route(async (request, id) => {
      const input = resumeRoomSchema.parse(await readJson(request));
      return access.resumeRoom(uuidSchema.parse(id), input.token);
    }),
  };
}
