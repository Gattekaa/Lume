const rotatedPlayerPortalStyles = [
  "data-[rotated=true]:[&>[data-radix-popper-content-wrapper]]:absolute!",
  "data-[rotated=true]:[&>[data-radix-popper-content-wrapper]]:top-auto!",
  "data-[rotated=true]:[&>[data-radix-popper-content-wrapper]]:left-auto!",
  "data-[rotated=true]:[&>[data-radix-popper-content-wrapper]]:right-3!",
  "data-[rotated=true]:[&>[data-radix-popper-content-wrapper]]:bottom-16!",
  "data-[rotated=true]:[&>[data-radix-popper-content-wrapper]]:transform-none!",
  "data-[rotated=true]:[&>[data-radix-popper-content-wrapper]:has([data-player-popover=microphone])]:right-auto!",
  "data-[rotated=true]:[&>[data-radix-popper-content-wrapper]:has([data-player-popover=microphone])]:left-3!",
  "data-[rotated=true]:[&>[data-radix-popper-content-wrapper]:has([data-player-select])]:top-3!",
  "data-[rotated=true]:[&>[data-radix-popper-content-wrapper]:has([data-player-select])]:bottom-auto!",
].join(" ");

export const playerSurfaceStyles = [
  "group/room @container/room relative size-full",
  "data-[rotated=true]:absolute data-[rotated=true]:left-1/2 data-[rotated=true]:top-1/2",
  "data-[rotated=true]:h-[100dvw] data-[rotated=true]:w-[100dvh]",
  "data-[rotated=true]:transform-[translate(-50%,-50%)_rotate(90deg)]",
  rotatedPlayerPortalStyles,
].join(" ");

export const playerPopoverStyles = [
  "z-50 w-80 max-w-[calc(100vw-24px)]",
  "max-h-[var(--radix-popover-content-available-height)] overflow-y-auto",
  "rounded-xl border border-[#39423f] bg-panel text-fg",
  "shadow-2xl shadow-black/60 focus:outline-none",
  "group-data-[rotated=true]/room:max-h-[calc(100dvw-82px)]",
  "group-data-[rotated=true]/room:max-w-[calc(100dvh-24px)]",
].join(" ");
