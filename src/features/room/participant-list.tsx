import { Microphone, MicrophoneSlash } from "@phosphor-icons/react";
import type { RoomState } from "../../../shared/protocol";
type Props = {
  room: RoomState | null;
  selfId?: string;
  owner: boolean;
  busy: boolean;
  onStopPresentation: (id: string) => void;
  onGrantPresentation: (id: string) => void;
  onRemoveParticipant: (id: string) => void;
};
export function ParticipantList({
  room,
  selfId,
  owner,
  busy,
  onStopPresentation,
  onGrantPresentation,
  onRemoveParticipant,
}: Props) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5">
      {room?.participants.map((participant) => (
        <article
          key={participant.id}
          className="border-b border-line py-4 first:pt-1 last:border-0"
        >
          <div className="flex items-center gap-3">
            <div
              className={`flex size-9 shrink-0 items-center justify-center rounded-md border border-line bg-panel text-sm ${participant.speaking ? "ring-2 ring-accent" : ""}`}
            >
              {participant.name.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm">
                {participant.name}
                {participant.id === selfId ? " (você)" : ""}
              </p>
              <p className="mt-1 text-xs text-muted">
                {participant.role === "owner" ? "Anfitrião" : "Convidado"} ·{" "}
                {participant.online ? "presente" : "reconectando"}
                {participant.speaking ? " · falando" : ""}
              </p>
            </div>
            {participant.mic ? (
              <Microphone size={16} className="text-accent" />
            ) : (
              <MicrophoneSlash size={16} className="text-muted" />
            )}
          </div>
          {owner && participant.id !== selfId && (
            <div className="mt-3 flex flex-wrap gap-3 text-xs">
              {room.presenterId === participant.id && (
                <button
                  disabled={busy}
                  className="min-h-8 text-accent underline"
                  onClick={() => onStopPresentation(participant.id)}
                >
                  Encerrar apresentação
                </button>
              )}
              {room.requests.includes(participant.id) && (
                <button
                  disabled={busy}
                  className="min-h-8 text-accent underline"
                  onClick={() => onGrantPresentation(participant.id)}
                >
                  Permitir apresentar
                </button>
              )}
              <button
                disabled={busy}
                className="min-h-8 text-[#efbbc5] hover:underline"
                onClick={() => onRemoveParticipant(participant.id)}
              >
                Remover
              </button>
            </div>
          )}
        </article>
      ))}
      <p className="mt-6 text-xs leading-6 text-muted">
        O anfitrião controla quem apresenta.
      </p>
    </div>
  );
}
