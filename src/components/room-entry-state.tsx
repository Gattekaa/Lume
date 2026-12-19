import Link from "next/link";
import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { BrandMark } from "./brand-mark";
import { Logo } from "./ui";

type Props = { intent: "create" | "join" };

export function RoomEntryState({ intent }: Props) {
  const joining = intent === "join";

  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-fg">
      <header className="px-6 py-6 sm:px-10 sm:py-8">
        <Logo />
      </header>
      <main
        id="main"
        className="flex flex-1 items-center justify-center px-6 pb-20 pt-10 sm:pb-28"
      >
        <section className="w-full max-w-md" aria-labelledby="entry-title">
          <div className="relative mb-8 h-26 w-28" aria-hidden="true">
            <div className="absolute bottom-4 left-0 right-4 top-1 rounded-[.875rem] border border-line opacity-45" />
            <div className="absolute bottom-1 left-3 right-1 top-3.5 grid place-items-center rounded-[.875rem] border border-line bg-surface shadow-[0_12px_24px_rgb(0_0_0/0.12)]">
              <BrandMark className="h-12 w-16 text-accent" />
            </div>
          </div>
          <div role="status" aria-live="polite" aria-atomic="true">
            <div className="flex items-center gap-3">
              <h1
                id="entry-title"
                className="text-balance text-[clamp(1.75rem,4vw,2.5rem)] font-medium leading-tight tracking-[-.055em]"
              >
                {joining ? "Entrando na sala" : "Criando sua sala"}
              </h1>
              <span
                aria-hidden="true"
                className="inline-flex h-4 shrink-0 items-center gap-[.1875rem] text-accent [&>span]:w-[.1875rem] [&>span]:rounded-[1px] [&>span]:bg-current [&>span]:animate-entry-signal motion-reduce:[&>span]:animate-none"
              >
                <span className="h-2" />
                <span className="h-3.5 [animation-delay:150ms]" />
                <span className="h-2.5 [animation-delay:300ms]" />
              </span>
            </div>
            <p className="mt-4 max-w-xs text-pretty text-sm leading-7 text-muted sm:text-[15px]">
              {joining
                ? "Validando seu convite e preparando a conexão. Você entra direto na conversa."
                : "Preparando seu espaço. O link para convidar outras pessoas vem a seguir."}
            </p>
          </div>
          <Link
            href="/"
            className="mt-8 inline-flex min-h-11 items-center gap-2 text-sm text-muted transition-colors hover:text-fg"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Voltar ao início
          </Link>
        </section>
      </main>
    </div>
  );
}
