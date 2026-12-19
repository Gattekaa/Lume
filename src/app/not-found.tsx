import { StatusPage } from "@/components/status-page";
export default function NotFound() {
  return (
    <StatusPage
      code="404"
      title="Esta página não está aqui."
      description="Confira o link que você recebeu ou volte ao início para abrir uma sala."
    />
  );
}
