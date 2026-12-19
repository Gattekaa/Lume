/** Shared document defaults also apply when the root error boundary replaces the layout. */
export const documentStyles = {
  root: "scheme-dark has-[#room-shell]:overflow-hidden has-[#room-shell]:overscroll-none",
  body: [
    "bg-canvas font-sans text-fg antialiased",
    "has-[#room-shell]:overflow-hidden has-[#room-shell]:overscroll-none",
    "selection:bg-accent selection:text-accent-ink",
    "[&_:where(button,a,input,select,textarea,video):focus-visible]:outline-2",
    "[&_:where(button,a,input,select,textarea,video):focus-visible]:outline-offset-4",
    "[&_:where(button,a,input,select,textarea,video):focus-visible]:outline-accent",
    "[&_:where(button:not(:disabled),a)]:cursor-pointer",
    "[&_:where(button:disabled)]:cursor-not-allowed",
    "[&_:where(button:disabled)]:opacity-45",
    "[&_:where(input,select,textarea)]:min-w-0",
    "[&_:where(button,a)]:transition-colors [&_:where(button,a)]:duration-150",
    "motion-reduce:[&_:where(button,a)]:transition-none",
  ].join(" "),
};
