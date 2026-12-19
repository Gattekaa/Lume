import type { WatchState } from "../../../shared/protocol";

/** Describe the room's last playback state, without claiming local player readiness. */
export function synchronizationStatus(
  watch: WatchState | undefined,
  connected: boolean,
) {
  if (!connected) return "Aguardando conexão";
  if (!watch || watch.seq === 0 || !watch.content.startsWith("https://"))
    return "Aguardando sincronização";
  if (watch.buffering) return "Carregando no player externo";
  return watch.playing
    ? "Reproduzindo no player externo"
    : "Reprodução pausada";
}
