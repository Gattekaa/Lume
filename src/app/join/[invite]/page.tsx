import { notFound } from "next/navigation";
import { AutoEntry } from "@/components/auto-entry";
import { privatePageMetadata } from "@/lib/seo";

export const metadata = privatePageMetadata(
  "Você recebeu um convite",
  "Entre em uma sala privada do Lume. Tela, voz e chat em companhia, sem precisar criar uma conta.",
);

export default async function Page({
  params,
}: {
  params: Promise<{ invite: string }>;
}) {
  const { invite } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(invite)) notFound();
  return <AutoEntry invite={invite} />;
}
