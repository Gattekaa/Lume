import { isIP } from "node:net";
import { HttpError } from "./errors.js";

const MAX_JSON_BYTES = 16 * 1024;

export function requireAllowedOrigin(
  request: Request,
  configuredOrigins?: string,
) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const allowed = new Set([
    new URL(request.url).origin,
    ...(configuredOrigins ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  ]);
  if (!allowed.has(origin)) throw new HttpError(403, "Origem não autorizada.");
}

/** Only the platform or the local Node entry point may supply the client IP. */
export function requestAddress(
  request: Request,
  environment: { VERCEL?: string; LUME_LOCAL_SERVER?: string } = {
    VERCEL: process.env.VERCEL,
    LUME_LOCAL_SERVER: process.env.LUME_LOCAL_SERVER,
  },
) {
  const value =
    environment.VERCEL === "1"
      ? request.headers.get("x-vercel-forwarded-for")
      : environment.LUME_LOCAL_SERVER === "1"
        ? request.headers.get("x-lume-client-ip")
        : null;
  return value && isIP(value.trim()) ? value.trim() : "unknown";
}

export async function readJson(request: Request): Promise<unknown> {
  const contentType = request.headers
    .get("content-type")
    ?.split(";")[0]
    .trim()
    .toLowerCase();
  if (contentType && contentType !== "application/json")
    throw new HttpError(415, "Envie os dados como JSON.");
  const length = Number(request.headers.get("content-length"));
  if (Number.isFinite(length) && length > MAX_JSON_BYTES)
    throw new HttpError(413, "Dados maiores que o permitido.");
  const reader = request.body?.getReader();
  if (!reader) return {};
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_JSON_BYTES) {
        await reader.cancel();
        throw new HttpError(413, "Dados maiores que o permitido.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "JSON inválido.");
  }
}
