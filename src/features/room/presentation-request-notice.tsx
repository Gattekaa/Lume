import { MonitorArrowUp } from "@phosphor-icons/react";
import { ErrorBox, button, secondaryButton } from "@/components/ui";

type Props = {
  name: string;
  additionalCount: number;
  canApprove: boolean;
  busy: boolean;
  connected: boolean;
  error?: string;
  onApprove: () => void;
  onViewRequests: () => void;
};

export function PresentationRequestNotice({
  name,
  additionalCount,
  canApprove,
  busy,
  connected,
  error,
  onApprove,
  onViewRequests,
}: Props) {
  return (
    <section
      aria-label="Pedido de apresentação"
      className="absolute inset-x-3 top-3 z-20 mx-auto flex max-w-xl flex-wrap items-center gap-3 rounded-lg border border-accent/30 bg-panel px-4 py-3 shadow-xl shadow-black/20"
    >
      <MonitorArrowUp
        size={21}
        aria-hidden="true"
        className="shrink-0 text-accent"
      />
      <div className="min-w-0 flex-1 basis-36">
        <p role="status" className="text-sm font-medium text-fg">
          {name} quer apresentar.
        </p>
        <p className="mt-1 text-xs leading-5 text-muted">
          {canApprove
            ? "Você decide quem compartilha a tela."
            : "Encerre a apresentação atual para autorizar a próxima."}
          {additionalCount > 0 &&
            ` Mais ${additionalCount} ${additionalCount === 1 ? "pedido aguarda" : "pedidos aguardam"}.`}
        </p>
      </div>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {(!canApprove || additionalCount > 0) && (
          <button className={secondaryButton} onClick={onViewRequests}>
            Ver pedidos
          </button>
        )}
        {canApprove && (
          <button
            className={button}
            disabled={busy || !connected}
            onClick={onApprove}
            aria-label={`Autorizar apresentação de ${name}`}
          >
            {busy ? "Autorizando…" : "Autorizar"}
          </button>
        )}
      </div>
      {error && (
        <div className="basis-full">
          <ErrorBox>{error}</ErrorBox>
        </div>
      )}
    </section>
  );
}
