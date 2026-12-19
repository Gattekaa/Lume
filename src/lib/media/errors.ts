export const CONNECTION_TIMEOUT = 20_000;
export const NETWORK_ERROR =
  "A rede pode impedir a conexão direta de áudio ou tela. O chat continua disponível. Tente novamente.";
export const NEGOTIATION_ERROR =
  "Não foi possível preparar a transmissão entre estes navegadores. Tente reconectar a mídia; o chat continua disponível.";
export function friendly(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError")
    return "A captura foi cancelada ou a permissão foi negada. Você pode tentar novamente.";
  if (name === "NotFoundError")
    return "Nenhum dispositivo compatível foi encontrado.";
  if (name === "NotReadableError")
    return "O dispositivo está ocupado ou não pode ser acessado.";
  return error instanceof Error
    ? error.message
    : "Não foi possível iniciar a mídia. Tente novamente.";
}
