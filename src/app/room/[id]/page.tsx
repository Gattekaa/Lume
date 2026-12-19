import { notFound } from "next/navigation";
import { RoomClient } from "@/components/room-client";
import { z } from "zod";
import { privatePageMetadata } from "@/lib/seo";

export const metadata = privatePageMetadata(
  "Sala privada",
  "Uma sala temporária do Lume para compartilhar a tela e conversar por voz e chat.",
);

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return <RoomClient id={id} />;
}
