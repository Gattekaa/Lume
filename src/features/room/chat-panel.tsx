import { clientId } from "@/lib/client-id";
import { ChatCircle, PaperPlaneTilt } from "@phosphor-icons/react";
import type { RefObject } from "react";
import type { Message } from "../../../shared/protocol";
import type { PendingMessage } from "./use-room-session";
type Props = {
  messages: Message[];
  pending: PendingMessage[];
  selfId?: string;
  expanded: boolean;
  active: boolean;
  text: string;
  setText: (value: string) => void;
  bottom: RefObject<HTMLDivElement | null>;
  onSend: (id: string, text: string) => Promise<void>;
};
export function ChatPanel({
  messages,
  pending,
  selfId,
  expanded,
  active,
  text,
  setText,
  bottom,
  onSend,
}: Props) {
  return (
    <>
      <div
        role="log"
        aria-label="Mensagens da sala"
        aria-live="polite"
        className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${expanded ? "pointer-events-auto space-y-2 rounded-lg border border-white/10 bg-black/85 px-3 py-3 text-white shadow-lg shadow-black/25 backdrop-blur-md" : "space-y-6 px-5 py-6"}`}
      >
        {!messages.length && !pending.length && (
          <div className="py-10">
            <ChatCircle size={25} weight="light" className="mb-4 text-muted" />
            <p className="text-sm font-medium">A conversa começa aqui.</p>
            <p className="mt-2 text-sm leading-6 text-muted">
              Envie uma mensagem para as pessoas da sala.
            </p>
          </div>
        )}
        {messages.map((message) => (
          <div key={message.id}>
            <div
              className={
                expanded ? "inline mr-1.5" : "mb-1.5 flex items-baseline gap-2"
              }
            >
              <span
                className={`text-xs font-medium ${message.participantId === selfId ? "text-accent" : "text-fg"}`}
              >
                {message.name}
                {expanded ? ":" : ""}
              </span>
              <time
                hidden={expanded}
                className="text-[11px] tabular-nums text-muted"
                dateTime={new Date(message.at).toISOString()}
              >
                {new Date(message.at).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </div>
            <p
              className={`${expanded ? "inline text-xs leading-5" : "text-sm leading-6"} break-words whitespace-pre-wrap text-fg`}
            >
              {message.text}
            </p>
          </div>
        ))}
        {pending.map((message) => (
          <div key={message.clientId} className="text-sm text-muted">
            <p className="break-words whitespace-pre-wrap leading-6">
              {message.text}
            </p>
            {message.status === "sending" ? (
              <span className="text-xs">Enviando…</span>
            ) : (
              <button
                disabled={!active}
                className="mt-1 min-h-8 text-xs text-[#e1c9a4] underline"
                onClick={() => void onSend(message.clientId, message.text)}
              >
                Falha no envio. Tentar novamente
              </button>
            )}
          </div>
        ))}
        <div ref={bottom} />
      </div>
      <form
        className={`shrink-0 ${expanded ? "pointer-events-auto pt-2" : "border-t border-line p-4"}`}
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim() || !active) return;
          void onSend(clientId(), text.trim());
          setText("");
        }}
      >
        <label htmlFor="chat-text" className="sr-only">
          Mensagem
        </label>
        <div
          className={`flex items-center gap-2 rounded-md border p-1.5 focus-within:border-accent ${expanded ? "border-white/20 bg-black/90 backdrop-blur-md" : "border-line bg-canvas"}`}
        >
          <input
            id="chat-text"
            disabled={!active}
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={2000}
            autoComplete="off"
            placeholder="Escreva uma mensagem…"
            className="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-base text-fg placeholder:text-muted sm:text-sm focus-visible:outline-offset-0"
          />
          <button
            disabled={!active || !text.trim()}
            aria-label="Enviar mensagem"
            className="flex size-10 shrink-0 items-center justify-center rounded bg-panel text-accent hover:bg-line"
          >
            <PaperPlaneTilt size={18} />
          </button>
        </div>
        <p
          className={`${expanded ? "hidden" : ""} mt-3 text-[11px] leading-5 text-muted`}
        >
          Últimas 100 mensagens · Apenas nesta sala
        </p>
      </form>
    </>
  );
}
