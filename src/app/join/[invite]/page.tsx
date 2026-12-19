import { notFound } from "next/navigation";
import { AutoEntry } from "@/components/auto-entry";
export default async function Page({
  params,
}: {
  params: Promise<{ invite: string }>;
}) {
  const { invite } = await params;
  if (!/^[A-Za-z0-9_-]{43}$/.test(invite)) notFound();
  return <AutoEntry invite={invite} />;
}
