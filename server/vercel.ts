import { createServer } from "node:http";
import { getDeadline, waitUntil } from "@vercel/functions";
import { databasePolicy } from "./database-policy.js";
import { REALTIME_PATH } from "../shared/endpoints.js";
import { createRealtimeServer } from "./realtime/server.js";

export const realtimeDrainMarginMs = databasePolicy.transactionTimeoutMs + 5000;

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
export function createVercelRealtimeServer(
  load = getRealtimeServer,
  lifecycle: {
    keepAlive?: (task: Promise<void>) => void;
    deadline?: () => Date | undefined;
  } = {},
) {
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
    const ready = Promise.resolve().then(load);
    const finished = new Promise<void>((resolve) => {
      const drain = () => {
        // Disconnect handlers schedule their database work during socket close.
        void ready
          .then((realtime) => realtime.drain())
          .catch(() => {})
          .finally(resolve);
      };
      socket.once("close", drain);
    });
    (lifecycle.keepAlive ?? waitUntil)(finished);
    const deadline = (lifecycle.deadline ?? getDeadline)();
    if (deadline) {
      const delay = Math.max(0, deadline.getTime() - Date.now() - realtimeDrainMarginMs);
      const rotation = setTimeout(() => socket.destroy(), delay);
      rotation.unref();
      socket.once("close", () => clearTimeout(rotation));
    }
    void ready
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
