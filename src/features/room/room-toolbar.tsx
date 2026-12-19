import { ErrorBox, button } from "@/components/ui";
import {
  ArrowsClockwise,
  Users,
  Broadcast,
  PuzzlePiece,
} from "@phosphor-icons/react";
import Link from "next/link";
import type { WatchState } from "../../../shared/protocol";
import { synchronizationStatus } from "./synchronization-status";
type Props = {
  expanded: boolean;
  watch: WatchState | undefined;
  connected: boolean;
  participantCount: number;
  error: string;
  fullscreenError: string;
  fullscreenFallback: boolean;
  mediaError: string | null;
  qualityNotice: string | null;
  ownerAwayUntil?: number | null;
  status: string;
  removed: boolean;
  closed?: boolean;
  hasAccess: boolean;
};
export function RoomToolbar({
  expanded,
  watch,
  connected,
  participantCount,
  error,
  fullscreenError,
  fullscreenFallback,
  mediaError,
  qualityNotice,
  ownerAwayUntil,
  status,
  removed,
  closed,
  hasAccess,
}: Props) {
  return (
    <>
      <div
        className={`${expanded ? "hidden" : "flex"} min-h-14 items-center justify-between gap-3`}
      >
        <div
          role="status"
          aria-label="Status da sincronização"
          className="flex min-w-0 flex-1 items-center gap-2 text-xs text-muted"
          title="Os controles de reprodução ficam no site do vídeo."
        >
          <Broadcast size={17} aria-hidden="true" className="shrink-0" />
          <span className="truncate">
            {synchronizationStatus(watch, connected)}
          </span>
        </div>
        <Link
          href="/extension"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Baixar extensão"
          title="Baixar extensão"
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 text-xs text-accent hover:underline"
        >
          <PuzzlePiece size={17} aria-hidden="true" />
          <span className="hidden sm:inline">Baixar extensão</span>
        </Link>
        <span className="flex shrink-0 items-center gap-2 whitespace-nowrap text-xs tabular-nums text-muted">
          <Users size={15} />
          {participantCount} {participantCount === 1 ? "pessoa" : "pessoas"}
        </span>
      </div>
      <div
        className={`${expanded ? "hidden" : ""} space-y-2 py-3 empty:hidden`}
      >
        <ErrorBox>{error}</ErrorBox>
        <ErrorBox>{fullscreenError}</ErrorBox>
        <ErrorBox>{mediaError}</ErrorBox>
        {fullscreenFallback && (
          <p role="status" className="text-xs text-muted">
            Modo expandido. A tela cheia nativa não está disponível neste
            navegador.
          </p>
        )}
        {qualityNotice && (
          <p role="status" className="text-xs leading-5 text-[#e1c9a4]">
            {qualityNotice}
          </p>
        )}
        {ownerAwayUntil && (
          <p
            role="status"
            className="rounded-md border border-[#63553f] bg-[#252119] px-4 py-3 text-sm text-[#e1c9a4]"
          >
            O anfitrião saiu. A sala será encerrada se ele não retornar em até
            dois minutos.
          </p>
        )}
        {status === "Falha" && !removed && (
          <button
            className="inline-flex min-h-11 items-center gap-2 text-sm text-accent"
            onClick={() => location.reload()}
          >
            <ArrowsClockwise size={16} />
            Tentar conectar novamente
          </button>
        )}
        {(removed || closed || (status === "Falha" && !hasAccess)) && (
          <Link href="/" className={button}>
            Voltar ao início
          </Link>
        )}
      </div>
    </>
  );
}
