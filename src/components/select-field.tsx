"use client";
import { usePlayerPortal } from "./player-portal";
import { useCallback, useEffect, useId, useRef } from "react";
import * as Select from "@radix-ui/react-select";
import { CaretDown, CaretUp, Check } from "@phosphor-icons/react";

type Option = { value: string; label: string; disabled?: boolean };
type Props = {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: Option[];
  description?: string;
  disabled?: boolean;
};
/** The trigger and popup share the app theme; Radix handles keyboard, focus and touch. */
export function SelectField({
  label,
  value,
  onValueChange,
  options,
  description,
  disabled,
}: Props) {
  const id = useId();
  const portalContainer = usePlayerPortal();
  const restoreBackground = useRef<(() => void) | null>(null);
  // The portalled menu traps focus. Also remove the covered page from keyboard/AT
  // navigation while it is open, restoring every previous inert value on close.
  const contentRef = useCallback((node: HTMLDivElement | null) => {
    restoreBackground.current?.();
    restoreBackground.current = null;
    if (!node) return;
    const background: HTMLElement[] = [];
    let branch: HTMLElement = node;
    while (branch.parentElement) {
      const parent = branch.parentElement;
      for (const sibling of Array.from(parent.children))
        if (
          sibling instanceof HTMLElement &&
          sibling !== branch &&
          !sibling.contains(node) &&
          !sibling.hasAttribute("data-radix-focus-guard")
        )
          background.push(sibling);
      if (parent === document.body) break;
      branch = parent;
    }
    const previous = background.map((element) => ({
      element,
      inert: element.inert,
    }));
    for (const { element } of previous) element.inert = true;
    restoreBackground.current = () => {
      for (const { element, inert } of previous) element.inert = inert;
    };
  }, []);
  useEffect(() => () => restoreBackground.current?.(), []);
  const selected = options.findIndex((option) => option.value === value);
  return (
    <div className="space-y-2">
      <label id={`${id}-label`} htmlFor={id} className="block text-sm text-fg">
        {label}
      </label>
      <Select.Root
        value={selected < 0 ? "" : String(selected)}
        onValueChange={(index) => {
          const option = options[Number(index)];
          if (option) onValueChange(option.value);
        }}
        disabled={disabled}
      >
        <Select.Trigger
          id={id}
          aria-labelledby={`${id}-label`}
          aria-describedby={description ? `${id}-description` : undefined}
          className="group flex min-h-11 w-full items-center justify-between gap-3 rounded-md border border-line bg-canvas px-3.5 py-3 text-left text-sm text-fg hover:border-muted data-[state=open]:border-accent disabled:opacity-45"
        >
          <span className="min-w-0 truncate">
            <Select.Value placeholder="Dispositivo indisponível">
              {selected >= 0 ? options[selected].label : undefined}
            </Select.Value>
          </span>
          <Select.Icon asChild>
            <CaretDown
              size={16}
              aria-hidden="true"
              className="shrink-0 text-muted transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
            />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal container={portalContainer}>
          <Select.Content
            ref={contentRef}
            data-player-select
            position="popper"
            align="start"
            sideOffset={6}
            collisionPadding={12}
            collisionBoundary={portalContainer}
            className="group-data-[rotated=true]/room:w-[296px] group-data-[rotated=true]/room:max-h-[calc(100dvw-24px)] z-50 max-h-[min(20rem,var(--radix-select-content-available-height))] w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-md border border-line bg-panel p-1 shadow-xl shadow-canvas/60"
          >
            <Select.ScrollUpButton className="flex h-7 items-center justify-center text-muted">
              <CaretUp size={15} />
            </Select.ScrollUpButton>
            <Select.Viewport>
              {options.map((option, index) => (
                <Select.Item
                  key={option.value}
                  value={String(index)}
                  disabled={option.disabled}
                  textValue={option.label}
                  className="relative flex min-h-11 cursor-pointer select-none items-center rounded px-3 py-2.5 pr-9 text-sm leading-5 text-fg outline-none data-[highlighted]:bg-line data-[highlighted]:text-fg data-[disabled]:pointer-events-none data-[disabled]:opacity-45"
                >
                  <Select.ItemText>
                    <span className="break-words whitespace-normal">
                      {option.label}
                    </span>
                  </Select.ItemText>
                  <Select.ItemIndicator className="absolute right-3 text-accent">
                    <Check size={16} weight="bold" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
            <Select.ScrollDownButton className="flex h-7 items-center justify-center text-muted">
              <CaretDown size={15} />
            </Select.ScrollDownButton>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
      {description && (
        <p id={`${id}-description`} className="text-xs leading-6 text-muted">
          {description}
        </p>
      )}
    </div>
  );
}
