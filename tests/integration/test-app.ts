import { createServer } from "node:http";
import { Readable } from "node:stream";
import { randomInt } from "node:crypto";
import {
  createHttpServices,
  type HttpServiceOptions,
} from "../../server/http/services";
import { createHttpHandlers } from "../../server/http/routes";
import { createRealtimeServer } from "../../server/realtime/server";

/** Test-only bridge. Production HTTP routing is provided by Next Route Handlers. */
export async function createTestApp(
  options: HttpServiceOptions & {
    brokerDatabaseUrl?: string;
    socketPath?: string;
    maintenanceInterval?: number;
  },
) {
  const realtime = await createRealtimeServer(options);
  const services = await createHttpServices(options);
  const handlers = createHttpHandlers(services);
  // Each isolated test client has a known, synthetic address. Never trust XFF.
  const clientAddress = `198.18.${randomInt(256)}.${randomInt(1, 255)}`;
  process.env.LUME_LOCAL_SERVER = "1";
  const http = createServer((incoming, outgoing) => {
    void (async () => {
      const url = new URL(incoming.url ?? "/", "http://localhost:3000");
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) {
        if (value !== undefined)
          headers.set(name, Array.isArray(value) ? value.join(", ") : value);
      }
      headers.set("x-lume-client-ip", clientAddress);
      const request = new Request(url, {
        method: incoming.method,
        headers,
        body: ["GET", "HEAD"].includes(incoming.method ?? "GET")
          ? undefined
          : Readable.toWeb(incoming),
        duplex: "half",
      } as RequestInit & { duplex: "half" });
      const path = url.pathname;
      let response: Response;
      const invite = path.match(/^\/invites\/([^/]+)(\/join)?$/);
      const resume = path.match(/^\/rooms\/([^/]+)\/resume$/);
      if (path === "/rooms" && request.method === "POST")
        response = await handlers.createRoom(request);
      else if (path === "/health" && request.method === "GET")
        response = await handlers.health(request);
      else if (path === "/cleanup" && request.method === "GET")
        response = await handlers.cleanup(request);
      else if (invite && !invite[2] && request.method === "GET")
        response = await handlers.invitation(request, invite[1]);
      else if (invite?.[2] && request.method === "POST")
        response = await handlers.joinRoom(request, invite[1]);
      else if (resume && request.method === "POST")
        response = await handlers.resumeRoom(request, resume[1]);
      else
        response = Response.json(
          { error: "Recurso não encontrado." },
          { status: path === "/rooms" ? 405 : 404 },
        );
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(await response.text());
    })().catch(() => {
      outgoing.writeHead(500);
      outgoing.end();
    });
  });
  http.on("upgrade", (...args) => realtime.http.emit("upgrade", ...args));
  let closed = false;
  return {
    http,
    io: realtime.io,
    db: services.db,
    cleanup: services.cleanup,
    drain: realtime.drain,
    async close() {
      if (closed) return;
      closed = true;
      const closing = http.listening
        ? new Promise<void>((resolve) => http.close(() => resolve()))
        : Promise.resolve();
      await realtime.close();
      await closing;
      await services.close();
    },
  };
}
