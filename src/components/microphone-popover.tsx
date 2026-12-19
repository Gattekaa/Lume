"use client";
import { usePlayerPortal } from "./player-portal";
import { useId, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import {
  Microphone,
  MicrophoneSlash,
  X,
  Waveform,
} from "@phosphor-icons/react";
import { SelectField } from "./select-field";
export interface MicrophoneOptions {
  enabled: boolean;
  speaking: boolean;
  disabled: boolean;
  device: string;
  devices: ReadonlyArray<{ deviceId: string; label: string }>;
  onToggle: () => Promise<void>;
  onDevice: (value: string) => Promise<void>;
}
export function MicrophonePopover({
  microphone,
  onOpenChange,
}: {
  microphone: MicrophoneOptions;
  onOpenChange: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false),
    [pending, setPending] = useState(false);
  const container = usePlayerPortal();
  const title = useId(),
    toggle = useRef<HTMLButtonElement>(null);
  function changed(value: boolean) {
    setOpen(value);
    onOpenChange(value);
  }
  async function run(action: () => Promise<void>) {
    setPending(true);
    try {
      await action();
    } finally {
      setPending(false);
    }
  }
  return (
    <Popover.Root open={open} onOpenChange={changed}>
      <Popover.Trigger asChild>
        <button
          aria-label="Microfone"
          title={
            microphone.enabled ? "Microfone ligado" : "Microfone desligado"
          }
          disabled={microphone.disabled}
          className={`relative flex size-10 shrink-0 items-center justify-center rounded focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-35 ${microphone.enabled ? "bg-accent/15 text-accent hover:bg-accent/25" : "text-white/85 hover:bg-white/15 hover:text-white"}`}
        >
          {microphone.enabled ? (
            <Microphone size={21} />
          ) : (
            <MicrophoneSlash size={21} />
          )}
          <span className="sr-only">
            {microphone.enabled ? "Ligado" : "Desligado"}
          </span>
          {microphone.speaking && (
            <span
              aria-hidden="true"
              className="absolute right-1.5 top-1.5 size-1.5 rounded-full bg-accent"
            />
          )}
        </button>
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Content
          aria-labelledby={title}
          data-player-popover="microphone"
          side="top"
          align="start"
          sideOffset={12}
          collisionPadding={12}
          collisionBoundary={container}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            toggle.current?.focus();
          }}
          className="z-50 w-80 max-w-[calc(100vw-24px)] max-h-[var(--radix-popover-content-available-height)] overflow-y-auto rounded-xl border border-[#39423f] bg-panel text-fg shadow-2xl shadow-black/60 focus:outline-none"
        >
          <div className="flex items-start gap-3 border-b border-line bg-gradient-to-br from-accent/10 to-transparent p-4">
            <span
              className={`flex size-10 shrink-0 items-center justify-center rounded-lg border ${microphone.enabled ? "border-accent/25 bg-accent/10 text-accent" : "border-line bg-canvas/60 text-muted"}`}
            >
              {microphone.enabled ? (
                <Microphone size={21} />
              ) : (
                <MicrophoneSlash size={21} />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <h2 id={title} className="text-sm font-medium">
                Microfone
              </h2>
              <p
                role="status"
                className="mt-1 flex items-center gap-1.5 text-xs text-muted"
              >
                {microphone.speaking ? (
                  <Waveform size={13} className="text-accent" />
                ) : (
                  <span
                    className={`size-1.5 rounded-full ${microphone.enabled ? "bg-accent" : "bg-muted"}`}
                  />
                )}{" "}
                {microphone.speaking
                  ? "Você está falando"
                  : microphone.enabled
                    ? "Ligado na sala"
                    : "Desligado"}
              </p>
            </div>
            <Popover.Close
              aria-label="Fechar microfone"
              className="-mr-1 -mt-1 flex size-8 shrink-0 items-center justify-center rounded text-muted hover:bg-white/5 hover:text-fg"
            >
              <X size={17} />
            </Popover.Close>
          </div>
          <div className="space-y-4 p-4">
            <SelectField
              label="Dispositivo de entrada"
              value={microphone.device}
              options={[
                { value: "", label: "Padrão do sistema" },
                ...microphone.devices
                  .filter((device) => device.deviceId)
                  .map((device, index) => ({
                    value: device.deviceId,
                    label: device.label || `Microfone ${index + 1}`,
                  })),
              ]}
              disabled={pending || microphone.disabled}
              onValueChange={(value) =>
                void run(() => microphone.onDevice(value))
              }
            />
            <button
              ref={toggle}
              disabled={pending || microphone.disabled}
              onClick={() => void run(microphone.onToggle)}
              className={`flex min-h-11 w-full items-center justify-center gap-2 rounded-md border px-4 py-2.5 text-sm font-medium disabled:opacity-45 ${microphone.enabled ? "border-line bg-canvas text-fg hover:bg-surface" : "border-transparent bg-accent text-accent-ink hover:bg-[#c2d9c8]"}`}
            >
              {microphone.enabled ? (
                <MicrophoneSlash size={17} />
              ) : (
                <Microphone size={17} />
              )}{" "}
              {pending
                ? "Ajustando…"
                : microphone.enabled
                  ? "Mutar"
                  : "Ligar microfone"}
            </button>
          </div>
          <Popover.Arrow className="fill-panel" width={14} height={7} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
