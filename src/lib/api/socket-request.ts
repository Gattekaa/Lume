import type { Ack } from "../../../shared/protocol";

const ACK_TIMEOUT_MS = 10_000;

export function request<Response = Record<string, never>>(
  send: (acknowledge: Ack<Response>) => void,
): Promise<Response> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timeout = setTimeout(() => {
      settled = true;
      reject(new Error("O servidor não respondeu. Tente novamente."));
    }, ACK_TIMEOUT_MS);

    const acknowledge: Ack<Response> = (result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (result.ok) resolve(result.data);
      else reject(new Error(result.error));
    };

    try {
      send(acknowledge);
    } catch (error) {
      settled = true;
      clearTimeout(timeout);
      reject(error);
    }
  });
}
