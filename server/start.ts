import { createServer } from "node:http";
import next from "next";
import { REALTIME_PATH } from "../shared/endpoints.js";
import { createRealtimeServer } from "./realtime/server.js";

const dev = process.argv.includes("--dev");
const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("PORT must be a valid TCP port.");
if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required.");

// This server replaces the header before Next receives any local request.
process.env.LUME_LOCAL_SERVER = "1";
Object.assign(process.env, { NODE_ENV: dev ? "development" : "production" });

// Next installs its own HMR upgrade listener; keep it separate from Socket.IO.
const nextUpgrades = createServer();
const app = next({
  dev,
  port,
  hostname: "0.0.0.0",
  webpack: true,
  httpServer: nextUpgrades,
});
await app.prepare();
const realtime = await createRealtimeServer({
  databaseUrl: process.env.DATABASE_URL,
  brokerDatabaseUrl: process.env.DATABASE_DIRECT_URL,
  origin: process.env.WEB_ORIGIN,
});
const handle = app.getRequestHandler();
const isRealtime = (url: string | undefined) => {
  const path = URL.parse(url ?? "/", "http://lume.internal")?.pathname;
  return path === REALTIME_PATH || !!path?.startsWith(REALTIME_PATH + "/");
};
const server = createServer((request, response) => {
  request.headers["x-lume-client-ip"] =
    request.socket.remoteAddress ?? "unknown";
  if (isRealtime(request.url)) {
    realtime.http.emit("request", request, response);
    return;
  }
  void handle(request, response).catch(() => {
    console.error("Lume Next request failed");
    if (!response.headersSent) response.writeHead(500);
    response.end();
  });
});
server.on("upgrade", (request, socket, head) => {
  if (isRealtime(request.url)) {
    realtime.http.emit("upgrade", request, socket, head);
    return;
  }
  if (nextUpgrades.listenerCount("upgrade"))
    nextUpgrades.emit("upgrade", request, socket, head);
  else socket.destroy();
});
let stopping = false;
async function stop() {
  if (stopping) return;
  stopping = true;
  server.close();
  await realtime.close();
  await app.close();
  process.exit(0);
}
process.once("SIGINT", () => void stop());
process.once("SIGTERM", () => void stop());
server.listen(port, "0.0.0.0", () =>
  console.log(`Lume listening on http://localhost:${port}`),
);
