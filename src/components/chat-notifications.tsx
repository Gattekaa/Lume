"use client";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { Message } from "../../shared/protocol";
const lifetime = 6000;
type Preview = { message: Message; expires: number };
/** Only live socket messages enter here; loading history never produces a preview. */
export function useChatNotifications(open: boolean, roomId: string) {
  const [previews, setPreviews] = useState<Preview[]>([]);
  const openRef = useRef(open),
    seen = useRef(new Set<string>());
  useLayoutEffect(() => {
    openRef.current = open;
    if (open) setPreviews([]);
  }, [open]);
  useEffect(() => {
    seen.current.clear();
    setPreviews([]);
  }, [roomId]);
  useEffect(() => {
    if (!previews.length) return;
    const timer = setTimeout(
      () =>
        setPreviews((current) =>
          current.filter((item) => item.expires > Date.now()),
        ),
      Math.max(
        0,
        Math.min(...previews.map((item) => item.expires)) - Date.now(),
      ),
    );
    return () => clearTimeout(timer);
  }, [previews]);
  const notify = useCallback((message: Message) => {
    if (seen.current.has(message.id)) return;
    seen.current.add(message.id);
    if (seen.current.size > 100)
      seen.current.delete(seen.current.values().next().value!);
    if (openRef.current) return;
    const now = Date.now();
    setPreviews((current) =>
      [
        ...current.filter((item) => item.expires > now),
        { message, expires: now + lifetime },
      ].slice(-3),
    );
  }, []);
  return { previews, notify };
}
export function ChatNotifications({ previews }: { previews: Preview[] }) {
  if (!previews.length) return null;
  return (
    <div
      role="log"
      aria-label="Novas mensagens"
      aria-live="polite"
      aria-relevant="additions"
      className="pointer-events-none absolute bottom-20 right-3 z-20 flex max-h-[calc(100%-96px)] w-80 max-w-[calc(100%-24px)] flex-col justify-end gap-2 overflow-hidden sm:right-4"
    >
      {previews.map(({ message }) => (
        <div
          key={message.id}
          data-chat-preview
          className="chat-preview shrink-0 rounded-lg border border-white/10 bg-black/85 px-3 py-2.5 text-xs leading-5 text-fg shadow-lg shadow-black/25 backdrop-blur-md"
          style={{ animationDuration: `${lifetime}ms` }}
        >
          <span className="mr-1.5 font-medium text-accent">
            {message.name}:
          </span>
          <span className="break-words whitespace-pre-wrap [overflow-wrap:anywhere] line-clamp-3">
            {message.text}
          </span>
        </div>
      ))}
    </div>
  );
}
