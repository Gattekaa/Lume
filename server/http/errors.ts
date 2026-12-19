import { z } from "zod";
import { PublicError, safeError } from "../security.js";
import { RateLimitError } from "../rate-limit.js";

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function jsonResponse(value: unknown, status = 200) {
  return Response.json(value, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export function httpErrorResponse(error: unknown) {
  if (error instanceof HttpError)
    return jsonResponse({ error: error.message }, error.status);
  if (error instanceof RateLimitError)
    return jsonResponse({ error: error.message }, 429);
  if (error instanceof PublicError || error instanceof z.ZodError)
    return jsonResponse({ error: safeError(error) }, 400);
  console.error(
    "Lume HTTP error",
    error instanceof Error ? error.name : "UnknownError",
  );
  return jsonResponse({ error: safeError(error) }, 500);
}
