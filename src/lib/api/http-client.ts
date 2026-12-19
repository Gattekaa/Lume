import { API_PATH, REALTIME_PATH } from "../../../shared/endpoints";

const HTTP_TIMEOUT_MS = 12_000;

export const API = API_PATH;
export const SOCKET = { origin: undefined, path: REALTIME_PATH };

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function responseErrorMessage(status: number, payload: unknown): string {
  if (status >= 500)
    return "O serviço está indisponível no momento. Tente novamente.";
  if (
    payload &&
    typeof payload === "object" &&
    "error" in payload &&
    typeof payload.error === "string"
  ) {
    return payload.error;
  }
  return "Não foi possível completar a ação.";
}

export async function api<Response>(
  path: string,
  body?: unknown,
  options: { signal?: AbortSignal } = {},
): Promise<Response> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timeout = setTimeout(abort, HTTP_TIMEOUT_MS);
  if (options.signal?.aborted) abort();
  else options.signal?.addEventListener("abort", abort, { once: true });

  try {
    const response = await fetch(`${API}${path}`, {
      method: body === undefined ? "GET" : "POST",
      credentials: "omit",
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const payload: unknown = await response.json().catch(() => null);
    if (!response.ok)
      throw new ApiError(
        responseErrorMessage(response.status, payload),
        response.status,
      );
    if (payload === null)
      throw new ApiError(
        "Não foi possível carregar a resposta do serviço.",
        502,
      );
    return payload as Response;
  } catch (error) {
    if (options.signal?.aborted || error instanceof ApiError) throw error;
    const message = controller.signal.aborted
      ? "O serviço demorou para responder. Tente novamente."
      : "Não foi possível conectar ao serviço. Confira sua conexão e tente novamente.";
    throw new ApiError(message, 0);
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener("abort", abort);
  }
}
