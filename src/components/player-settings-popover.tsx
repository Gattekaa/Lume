"use client";
import { usePlayerPortal } from "./player-portal";
import { useId, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Gear, X } from "@phosphor-icons/react";
import { SelectField } from "./select-field";
import {
  screenProfiles,
  screenFrameRates,
  screenPriorities,
  type ScreenQuality,
  type ScreenFrameRate,
  type ScreenPriority,
} from "@/lib/media-quality";
export interface PlayerSettings {
  quality: ScreenQuality;
  frameRate: ScreenFrameRate;
  priority: ScreenPriority;
  disabled: boolean;
  onRetry: () => void;
  notice: string | null;
  onPriority: (priority: ScreenPriority) => Promise<void>;
  onFrameRate: (frameRate: ScreenFrameRate) => Promise<void>;
  onQuality: (quality: ScreenQuality) => Promise<void>;
}
export function PlayerSettingsPopover({
  settings,
  onOpenChange,
}: {
  settings: PlayerSettings;
  onOpenChange: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const container = usePlayerPortal();
  const title = useId(),
    frameRateGroup = useId(),
    priorityGroup = useId(),
    panel = useRef<HTMLDivElement>(null);
  function changed(value: boolean) {
    setOpen(value);
    onOpenChange(value);
  }
  return (
    <Popover.Root open={open} onOpenChange={changed}>
      <Popover.Trigger asChild>
        <button
          aria-label="Configurações do player"
          title="Configurações do player"
          className={`flex size-10 shrink-0 items-center justify-center rounded text-white/85 hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-accent ${open ? "bg-white/10 text-white" : ""}`}
        >
          <Gear size={21} />
        </button>
      </Popover.Trigger>
      <Popover.Portal container={container}>
        <Popover.Content
          ref={panel}
          aria-labelledby={title}
          data-player-popover="settings"
          side="top"
          align="end"
          sideOffset={12}
          collisionPadding={12}
          collisionBoundary={container}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            panel.current
              ?.querySelector<HTMLButtonElement>("[role=combobox]")
              ?.focus();
          }}
          className="z-50 max-h-[var(--radix-popover-content-available-height)] w-80 max-w-[calc(100vw-24px)] overflow-y-auto rounded-xl border border-[#39423f] bg-panel text-fg shadow-2xl shadow-black/60 focus:outline-none"
        >
          <div className="flex items-start gap-3 border-b border-line bg-gradient-to-br from-accent/10 to-transparent p-3 sm:p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas/60 text-accent">
              <Gear size={21} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id={title} className="text-sm font-medium">
                Configurações do player
              </h2>
              <p className="hidden mt-1 text-xs text-muted sm:block">
                Qualidade para você
              </p>
            </div>
            <Popover.Close
              aria-label="Fechar configurações do player"
              className="-mr-1 -mt-1 flex size-8 shrink-0 items-center justify-center rounded text-muted hover:bg-white/5 hover:text-fg"
            >
              <X size={17} />
            </Popover.Close>
          </div>
          <div className="px-4 py-2 sm:py-3">
            <SelectField
              label="Resolução"
              value={settings.quality}
              disabled={settings.disabled}
              onValueChange={(value) =>
                void settings.onQuality(value as ScreenQuality)
              }
              options={Object.entries(screenProfiles).map(
                ([value, profile]) => ({ value, label: profile.label }),
              )}
            />
          </div>
          <fieldset className="border-t border-line px-4 py-2 sm:py-3">
            <legend className="sr-only">Prioridade da transmissão</legend>
            <p
              aria-hidden="true"
              className="mb-2 text-xs font-medium text-muted"
            >
              Priorizar
            </p>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-canvas p-1">
              {screenPriorities.map(({ value, label }) => (
                <label
                  key={value}
                  className={`flex min-h-10 cursor-pointer items-center justify-center rounded-md px-2 text-xs focus-within:outline-2 focus-within:outline-accent ${settings.priority === value ? "bg-accent/15 text-accent" : "text-muted hover:bg-white/5"} ${settings.disabled ? "cursor-wait opacity-50" : ""}`}
                >
                  <input
                    type="radio"
                    name={priorityGroup}
                    aria-label={label}
                    value={value}
                    checked={settings.priority === value}
                    disabled={settings.disabled}
                    onChange={() => void settings.onPriority(value)}
                    className="sr-only"
                  />
                  {label}
                </label>
              ))}
            </div>
            <p className="sr-only mt-2 text-xs leading-5 text-muted sm:not-sr-only">
              {settings.priority === "motion"
                ? "Adapta a resolução para manter o movimento."
                : "Preserva os detalhes; pode reduzir FPS sob carga."}
            </p>
          </fieldset>
          <fieldset className="border-t border-line px-4 py-2 sm:py-3">
            <legend className="sr-only">Taxa de quadros</legend>
            <p
              aria-hidden="true"
              className="mb-2 text-xs font-medium text-muted"
            >
              Taxa de quadros
            </p>
            <div className="grid grid-cols-[1.5fr_1fr_1fr] gap-1 rounded-lg border border-line bg-canvas p-1">
              {screenFrameRates.map(({ value, label }) => (
                <label
                  key={value}
                  className={`flex min-h-10 cursor-pointer items-center justify-center rounded-md px-1 text-xs focus-within:outline-2 focus-within:outline-accent ${settings.frameRate === value ? "bg-accent/15 text-accent" : "text-muted hover:bg-white/5"} ${settings.disabled ? "cursor-wait opacity-50" : ""}`}
                >
                  <input
                    type="radio"
                    name={frameRateGroup}
                    aria-label={label}
                    value={value}
                    checked={settings.frameRate === value}
                    disabled={settings.disabled}
                    onChange={() =>
                      void settings.onFrameRate(value as ScreenFrameRate)
                    }
                    className="sr-only"
                  />
                  {label}
                </label>
              ))}
            </div>
            <p className="sr-only mt-2 text-xs leading-5 text-muted sm:not-sr-only">
              {settings.frameRate === "auto"
                ? "Adapta os FPS à transmissão e à sua conexão."
                : `Até ${settings.frameRate} FPS, conforme a fonte e o dispositivo.`}
            </p>
          </fieldset>
          <div
            className={`${settings.notice ? "block" : "hidden"} border-t border-line px-4 py-3 sm:block`}
          >
            <p className="hidden text-xs leading-5 text-muted sm:block">
              Esta escolha afeta somente o vídeo que você recebe.
            </p>
            {settings.notice && (
              <p
                role="status"
                className="mt-2 text-xs leading-5 text-[#e1c9a4]"
              >
                {settings.notice}
              </p>
            )}
            {settings.notice && !settings.disabled && (
              <button
                onClick={settings.onRetry}
                className="mt-2 min-h-9 text-xs text-accent underline underline-offset-4"
              >
                Tentar aplicar novamente
              </button>
            )}
          </div>
          <Popover.Arrow className="fill-panel" width={14} height={7} />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
