import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  DownloadSimple,
} from "@phosphor-icons/react/dist/ssr";
import { Header, button } from "@/components/ui";
import { publicPageMetadata } from "@/lib/seo";

export const metadata = publicPageMetadata(
  "/extension",
  "Extensão para assistir junto | Lume",
  "Baixe a extensão experimental do Lume e veja como instalar no Chrome, Brave ou Edge para sincronizar a reprodução em players externos.",
);

export default function Extension() {
  return (
    <>
      <Header />
      <main
        id="main"
        className="mx-auto max-w-[800px] px-5 py-10 sm:px-8 sm:py-16"
      >
        <Link
          href="/"
          className="mb-9 inline-flex min-h-11 items-center gap-2 text-sm text-muted hover:text-fg"
        >
          <ArrowLeft size={16} />
          Voltar ao início
        </Link>
        <h1 className="text-4xl font-medium tracking-[-.04em]">
          Assistir em companhia.
        </h1>
        <p className="mt-5 max-w-xl text-base leading-7 text-muted">
          A extensão sincroniza a reprodução. Cada pessoa abre o conteúdo no
          próprio navegador; o vídeo permanece no site de origem.
        </p>
        <div className="mt-7 flex flex-col items-start gap-3">
          <a
            href="/api/extension/download"
            download="lume-extension.zip"
            className={button}
          >
            <DownloadSimple size={18} aria-hidden="true" />
            Baixar extensão
          </a>
          <p className="text-sm leading-6 text-muted">
            Arquivo ZIP para Chrome, Brave e Edge no computador. Instalação
            manual.
          </p>
        </div>
        <div className="my-9 rounded-md border border-line bg-surface p-5 text-sm leading-6">
          <p className="font-medium text-accent">Extensão experimental</p>
          <p className="mt-2 text-muted">
            A sincronização acontece no player externo. O adaptador para o
            Internet Archive ainda precisa de validação no provedor real. Não
            anunciamos compatibilidade com serviços comerciais.
          </p>
        </div>
        <section className="border-t border-line py-7">
          <h2 className="text-base font-medium">Como instalar</h2>
          <ol className="mt-5 list-decimal space-y-4 pl-5 text-sm leading-7 text-muted">
            <li>
              Baixe o ZIP acima e extraia a pasta{" "}
              <strong className="font-medium text-fg">lume-extension</strong>.
            </li>
            <li>
              Abra o gerenciador de extensões do navegador e ative o{" "}
              <strong className="font-medium text-fg">
                Modo do desenvolvedor
              </strong>
              .
              <p className="mt-2 text-xs leading-6">
                Chrome: <code>chrome://extensions</code>
                <br />
                Brave: <code>brave://extensions</code>
                <br />
                Edge: <code>edge://extensions</code>
              </p>
            </li>
            <li>
              Clique em{" "}
              <strong className="font-medium text-fg">
                Carregar sem compactação
              </strong>{" "}
              e selecione a pasta extraída, onde está o arquivo{" "}
              <code>manifest.json</code>.
            </li>
            <li>
              Abra uma sala e use o popup para conectar essa aba. Depois, faça o
              mesmo na aba do player.
            </li>
            <li>Mantenha a sala aberta enquanto estiver assistindo.</li>
          </ol>
        </section>
        <section className="border-t border-line py-7">
          <h2 className="text-base font-medium">
            O conteúdo continua com você
          </h2>
          <p className="mt-3 text-sm leading-7 text-muted">
            A extensão não coleta cookies, senhas ou tokens do provedor. Não
            contorna DRM nem retransmite vídeo. Somente comandos de reprodução
            passam pela sala.
          </p>
        </section>
        <Link href="/new" className={`${button} mt-5`}>
          Abrir uma sala
          <ArrowUpRight size={16} />
        </Link>
      </main>
    </>
  );
}
