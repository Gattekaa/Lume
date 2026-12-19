import Link from "next/link";
import { BrandMark } from "./brand-mark";
import { ArrowUpRight, PuzzlePiece } from "@phosphor-icons/react/dist/ssr";
export const button =
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-md border border-transparent bg-accent px-4 py-2.5 text-sm font-medium text-accent-ink hover:bg-[#c2d9c8] active:translate-y-px motion-reduce:transform-none disabled:opacity-45";
export const secondaryButton =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-line bg-surface px-3.5 py-2 text-sm font-medium text-fg hover:bg-panel active:translate-y-px motion-reduce:transform-none";
export const iconButton =
  "inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-line bg-surface text-muted hover:bg-panel hover:text-fg";
export const input =
  "w-full rounded-md border border-line bg-canvas px-3.5 py-3 text-sm text-fg placeholder:text-muted";
export function Logo() {
  return (
    <Link
      href="/"
      aria-label="Lume, início"
      className="inline-flex items-center gap-2.5 text-xl font-semibold tracking-[-.055em] text-fg"
    >
      <BrandMark className="h-6 w-8 shrink-0 text-accent" />
      Lume<span className="text-muted">.</span>
    </Link>
  );
}
export function Header() {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex h-[72px] max-w-[1280px] items-center justify-between gap-3 px-5 sm:px-8">
        <Logo />
        <nav
          aria-label="Principal"
          className="flex items-center gap-2 text-sm sm:gap-6"
        >
          <Link
            href="/extension"
            aria-label="Baixar extensão"
            title="Baixar extensão"
            className="inline-flex size-11 shrink-0 items-center justify-center gap-2 text-muted hover:text-fg sm:w-auto"
          >
            <PuzzlePiece size={20} aria-hidden="true" />
            <span className="hidden sm:inline">Extensão</span>
          </Link>
          <Link href="/new" className={secondaryButton}>
            Criar sala <ArrowUpRight size={16} />
          </Link>
        </nav>
      </div>
    </header>
  );
}
export function ErrorBox({ children }: { children: React.ReactNode }) {
  return children ? (
    <p
      role="alert"
      className="rounded-md border border-[#634849] bg-[#2a2023] px-4 py-3 text-sm leading-relaxed text-[#f3c7c8]"
    >
      {children}
    </p>
  ) : null;
}
