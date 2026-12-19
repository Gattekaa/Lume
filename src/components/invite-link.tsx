"use client";
import { useEffect, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Check, Copy, X } from "@phosphor-icons/react";
import { button, input } from "./ui";

export function InviteLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false),
    [error, setError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    generation = useRef(0);
  const copyButton = useRef<HTMLButtonElement>(null),
    manualInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    generation.current++;
    setCopied(false);
    setError("");
    if (timer.current) clearTimeout(timer.current);
    return () => {
      generation.current++;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [url]);
  async function copy() {
    const attempt = ++generation.current;
    if (timer.current) clearTimeout(timer.current);
    setCopied(false);
    setError("");
    try {
      await navigator.clipboard.writeText(url);
      if (attempt !== generation.current) return;
      setCopied(true);
      timer.current = setTimeout(() => setCopied(false), 3000);
    } catch {
      if (attempt !== generation.current) return;
      setError(
        "Não foi possível copiar automaticamente. Selecione o link abaixo e use Copiar no seu dispositivo.",
      );
    }
  }
  return (
    <Popover.Root
      open={!!error}
      onOpenChange={(open) => {
        if (!open) setError("");
      }}
    >
      <Popover.Anchor asChild>
        <div
          id="room-invite"
          role="group"
          aria-label="Convide outras pessoas"
          className="flex min-w-0 items-center gap-2 lg:w-full lg:max-w-[640px]"
        >
          <label htmlFor="room-invite-url" className="sr-only">
            Link de convite
          </label>
          <input
            id="room-invite-url"
            readOnly
            value={url}
            spellCheck={false}
            className={`${input} hidden min-w-0 flex-1 lg:block`}
            onFocus={(event) => event.currentTarget.select()}
            onClick={(event) => event.currentTarget.select()}
          />
          <button
            ref={copyButton}
            onClick={() => void copy()}
            title="Copiar link de convite"
            className={`${button} shrink-0`}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />}
            <span>{copied ? "Copiado" : "Copiar link"}</span>
          </button>
          <span role="status" className="sr-only">
            {copied ? "Link copiado. Agora é só enviar." : ""}
          </span>
        </div>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          aria-label="Copiar convite manualmente"
          side="bottom"
          align="end"
          sideOffset={10}
          collisionPadding={12}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            manualInput.current?.focus();
            manualInput.current?.select();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            copyButton.current?.focus({ preventScroll: true });
          }}
          className="z-50 w-80 max-w-[calc(100vw-24px)] rounded-xl border border-line bg-panel p-4 text-fg shadow-xl shadow-black/50"
        >
          <div className="mb-3 flex items-start gap-3">
            <p role="alert" className="flex-1 text-xs leading-5 text-muted">
              {error}
            </p>
            <Popover.Close
              aria-label="Fechar aviso de cópia"
              className="flex size-8 shrink-0 items-center justify-center rounded text-muted hover:bg-line hover:text-fg"
            >
              <X size={16} />
            </Popover.Close>
          </div>
          <label htmlFor="room-invite-manual-url" className="sr-only">
            Link para copiar manualmente
          </label>
          <input
            ref={manualInput}
            id="room-invite-manual-url"
            readOnly
            value={url}
            spellCheck={false}
            className={`${input} text-base`}
            onFocus={(event) => event.currentTarget.select()}
            onClick={(event) => event.currentTarget.select()}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
