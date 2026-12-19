import { AutoEntry } from "@/components/auto-entry";
import { privatePageMetadata } from "@/lib/seo";

export const metadata = privatePageMetadata(
  "Abrir sala",
  "Crie uma sala temporária para compartilhar a tela, conversar por voz e trocar mensagens, sem cadastro.",
);

export default function Page() {
  return <AutoEntry />;
}
