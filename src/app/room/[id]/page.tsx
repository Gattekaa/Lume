import { notFound } from "next/navigation";
import { RoomClient } from "@/components/room-client";
import { z } from "zod";
export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return <RoomClient id={id} />;
}
