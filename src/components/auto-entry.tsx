"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useEnterRoom } from "@/lib/room-queries";
import { readable } from "@/lib/api";
import type { JoinResult } from "../../shared/protocol";
import { StatusPage } from "./status-page";

/** Mutation retry is explicit; effect replay must not create a second room. */
export function AutoEntry({ invite }: { invite?: string }) {
  const router = useRouter(),
    mutation = useEnterRoom(invite);
  const operation = useRef<Promise<JoinResult> | null>(null);
  const [attempt, setAttempt] = useState(0);
  const mutate = mutation.mutateAsync;
  useEffect(() => {
    let active = true;
    if (!operation.current) operation.current = mutate();
    operation.current
      .then((result) => {
        if (active) router.replace(`/room/${result.roomId}`);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [invite, router, attempt, mutate]);
  if (mutation.isError)
    return (
      <StatusPage
        code="Sala privada"
        title="Não foi possível entrar."
        description={readable(mutation.error)}
        alert
        onRetry={() => {
          if (invite) sessionStorage.removeItem(`entre:joined:${invite}`);
          operation.current = null;
          mutation.reset();
          setAttempt((value) => value + 1);
        }}
      />
    );
  return (
    <main
      id="main"
      className="flex min-h-[100dvh] items-center justify-center px-6"
    >
      <div className="w-full max-w-sm space-y-5" aria-busy="true">
        <p role="status" className="text-base text-muted">
          {invite ? "Entrando na sala…" : "Abrindo sua sala…"}
        </p>
        <div aria-hidden="true" className="h-1 w-full rounded bg-line" />
      </div>
    </main>
  );
}
