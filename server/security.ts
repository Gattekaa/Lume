import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
export const createCapabilityToken = () =>
  randomBytes(32).toString("base64url");
export const hashCapability = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const uuidSchema = z.string().uuid();
export const capabilitySchema = z.string().min(32).max(100);
export const displayNameSchema = z.string().trim().min(1).max(40);
export class PublicError extends Error {}
export function fail(message: string): never {
  throw new PublicError(message);
}
export function safeError(error: unknown) {
  return error instanceof z.ZodError
    ? "Dados inválidos."
    : error instanceof PublicError
      ? error.message
      : "Não foi possível concluir. Tente novamente.";
}
