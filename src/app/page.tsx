import Link from "next/link";
import {
  ArrowRight,
  Monitor,
  Microphone,
  ChatText,
  LinkSimple,
  UsersThree,
} from "@phosphor-icons/react/dist/ssr";
import { Header, button } from "@/components/ui";
import { PreviewPlayer } from "@/components/preview-player";
import { SiteStructuredData } from "@/components/site-structured-data";
import { publicPageMetadata, site } from "@/lib/seo";

export const metadata = publicPageMetadata("/", site.title, site.description);

export default function Home() {
  return (
    <>
      <SiteStructuredData />
      <Header />
      <main id="main" className="mx-auto max-w-7xl px-5 sm:px-8">
        <section className="grid items-center gap-12 py-14 md:py-20 lg:grid-cols-[.85fr_1.15fr] lg:gap-16">
          <div className="max-w-lg">
            <h1 className="text-[clamp(2.8rem,5vw,4.5rem)] leading-[1.08] font-medium tracking-[-.055em]">
              Uma sala.
              <br />
              <span className="text-muted">Só vocês.</span>
            </h1>
            <p className="mt-6 max-w-sm text-base leading-7 text-muted">
              Compartilhe a tela, converse e assista junto. Abra uma sala e
              envie o link. Sem cadastro.
            </p>
            <Link href="/new" className={`${button} mt-8`}>
              Abrir minha sala <ArrowRight size={18} />
            </Link>
          </div>
          <PreviewPlayer />
        </section>
        <section
          aria-label="Sobre a sala"
          className="grid gap-8 border-t border-line py-9 md:grid-cols-[.85fr_1.15fr] lg:gap-16"
        >
          <div>
            <h2 className="text-sm font-medium">Entre, compartilhe, saia.</h2>
            <p className="mt-2 max-w-xs text-sm leading-6 text-muted">
              Sem perfis para preencher ou salas para organizar depois.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
            <div className="flex gap-3">
              <LinkSimple size={19} className="mt-0.5 shrink-0 text-accent" />
              <div>
                <h3 className="text-sm font-medium">Convide pelo link</h3>
                <p className="mt-1 text-sm leading-6 text-muted">
                  Quem recebe entra direto.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <UsersThree size={19} className="mt-0.5 shrink-0 text-accent" />
              <div>
                <h3 className="text-sm font-medium">Sem cadastro</h3>
                <p className="mt-1 text-sm leading-6 text-muted">
                  Um link é suficiente para participar.
                </p>
              </div>
            </div>
          </div>
        </section>
        <section
          aria-label="Recursos da sala"
          className="grid gap-6 border-t border-line py-9 md:grid-cols-[.85fr_1.15fr] lg:gap-16"
        >
          <div>
            <h2 className="text-sm font-medium">
              O que você traz para a conversa?
            </h2>
            <p className="mt-2 max-w-xs text-sm leading-6 text-muted">
              Uma janela, um projeto ou só a sua companhia.
            </p>
          </div>
          <div className="space-y-5">
            {[
              [Monitor, "Sua tela", "Uma aba, janela ou tela inteira."],
              [
                Microphone,
                "Sua voz",
                "O microfone só liga quando você quiser.",
              ],
              [
                ChatText,
                "Sua conversa",
                "Mensagens continuam disponíveis se a mídia falhar.",
              ],
            ].map(([Icon, title, copy]) => {
              const I = Icon as typeof Monitor;
              return (
                <div key={String(title)} className="flex items-start gap-3">
                  <I size={19} className="mt-0.5 shrink-0 text-muted" />
                  <div>
                    <h3 className="text-sm font-medium">{String(title)}</h3>
                    <p className="mt-1 text-sm leading-6 text-muted">
                      {String(copy)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </main>
      <footer className="mt-4 border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-4 px-5 py-6 text-xs leading-6 text-muted sm:px-8">
          <span>Salas temporárias. Sem gravação.</span>
          <Link
            href="/extension"
            className="underline-offset-4 hover:text-fg hover:underline"
          >
            Baixar extensão
          </Link>
        </div>
      </footer>
    </>
  );
}
