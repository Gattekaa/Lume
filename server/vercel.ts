import { createServer } from "node:http";
import { REALTIME_PATH } from "../shared/endpoints.js";
import { createRealtimeServer } from "./realtime/server.js";

let pending: ReturnType<typeof createRealtimeServer> | undefined;

export function getRealtimeServer() {
  if (pending) return pending;
  const { DATABASE_URL, DATABASE_DIRECT_URL, WEB_ORIGIN } = process.env;
  if (!DATABASE_URL || !DATABASE_DIRECT_URL || !WEB_ORIGIN)
    throw new Error(
      "Configure DATABASE_URL, DATABASE_DIRECT_URL and WEB_ORIGIN.",
    );

  pending = createRealtimeServer({
    databaseUrl: DATABASE_URL,
    brokerDatabaseUrl: DATABASE_DIRECT_URL,
    origin: WEB_ORIGIN,
  });
  void pending.catch(() => {
    pending = undefined;
  });
  return pending;
}

/** Only Socket.IO upgrades reach this Function; HTTP APIs belong to Next. */
export function createVercelRealtimeServer(load = getRealtimeServer) {
  const server = createServer((_request, response) => {
    response.writeHead(404, { "Cache-Control": "no-store" });
    response.end();
  });
  server.on("upgrade", (request, socket, head) => {
    const url = URL.parse(request.url ?? "/", "http://lume.internal");
    // Both the public socket path and rewritten Function URL are accepted.
    if (
      !url ||
      ![
        REALTIME_PATH,
        REALTIME_PATH + "/",
        "/api/realtime",
        "/api/realtime/",
      ].includes(url.pathname)
    ) {
      socket.destroy();
      return;
    }
    request.url = REALTIME_PATH + "/" + url.search;
    void Promise.resolve()
      .then(load)
      .then((realtime) => {
        if (!socket.destroyed)
          realtime.http.emit("upgrade", request, socket, head);
      })
      .catch(() => {
        console.error("Lume realtime initialization failed");
        socket.destroy();
      });
  });
  return server;
}
