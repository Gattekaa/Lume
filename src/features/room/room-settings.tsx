import { secondaryButton } from "@/components/ui";
import { ArrowUpRight, ArrowsClockwise } from "@phosphor-icons/react";
import Link from "next/link";
import type { RefObject } from "react";
type Props = {
  panelRef: RefObject<HTMLElement | null>;
  active: boolean;
  busy: boolean;
  owner: boolean;
  onClose: () => void;
  onReconnect: () => void;
  onRotateInvite: () => void;
  onCloseRoom: () => void;
};
export function RoomSettings({
  panelRef,
  active,
  busy,
  owner,
  onClose,
  onReconnect,
  onRotateInvite,
  onCloseRoom,
}: Props) {
  return (
    <section
      ref={panelRef}
      id="room-settings"
      tabIndex={-1}
      aria-label="Configurações da sala"
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5"
    >
      <div className="mb-8 flex items-center justify-between">
        <h2 className="text-sm font-medium">Configurações</h2>
        <button
          onClick={onClose}
          className="min-h-11 px-2 text-xs text-muted hover:text-fg"
        >
          Fechar
        </button>
      </div>

      <button
        disabled={!active}
        className={`${secondaryButton} mt-4 w-full text-xs`}
        onClick={onReconnect}
      >
        <ArrowsClockwise size={15} />
        Reconectar mídia
      </button>
      {owner && (
        <div className="mt-5 flex flex-col items-start gap-3">
          <button
            disabled={busy || !active}
            className={`${secondaryButton} w-full whitespace-normal text-left text-xs`}
            onClick={onRotateInvite}
          >
            Revogar convite e gerar outro
          </button>
          <button
            disabled={busy || !active}
            className="min-h-11 text-sm text-[#efbbc5] hover:underline"
            onClick={onCloseRoom}
          >
            Encerrar sala
          </button>
        </div>
      )}
      <p className="mt-7 border-t border-line pt-5 text-xs leading-6 text-muted">
        Se a conexão do anfitrião cair, há dois minutos para retornar. Ao clicar
        em Sair, o anfitrião encerra a sala para todos.
      </p>
      <Link
        href="/extension"
        target="_blank"
        rel="noopener noreferrer"
        className="mt-5 inline-flex min-h-11 items-center gap-2 text-xs text-accent underline underline-offset-4"
      >
        Baixar extensão
        <ArrowUpRight size={13} />
      </Link>
    </section>
  );
}
