import Link from "next/link";
import { ArrowLeft, ArrowClockwise } from "@phosphor-icons/react/dist/ssr";
import { Header, button, secondaryButton } from "./ui";

export function StatusPage({
  code,
  title,
  description,
  onRetry,
  alert = false,
}: {
  code: string;
  title: string;
  description: string;
  onRetry?: () => void;
  alert?: boolean;
}) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-canvas text-fg">
      <Header />
      <main
        id="main"
        className="mx-auto flex w-full max-w-[1280px] flex-1 items-center px-5 py-16 sm:px-8"
      >
        <div className="w-full max-w-xl border-l border-line pl-6 sm:pl-10">
          <p className="mb-6 font-mono text-xs uppercase tracking-[.16em] text-accent">
            {code}
          </p>
          <h1 className="text-[clamp(2rem,5vw,3.5rem)] font-medium leading-[1.1] tracking-[-.05em]">
            {title}
          </h1>
          <p
            role={alert ? "alert" : undefined}
            className="mt-5 max-w-md text-sm leading-7 text-muted"
          >
            {description}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            {onRetry && (
              <button className={button} onClick={onRetry}>
                <ArrowClockwise size={17} />
                Tentar novamente
              </button>
            )}
            <Link href="/" className={onRetry ? secondaryButton : button}>
              <ArrowLeft size={17} />
              Voltar ao início
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
