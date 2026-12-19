"use client";
import { useEffect } from "react";
import { useQueryErrorResetBoundary } from "@tanstack/react-query";
import { StatusPage } from "@/components/status-page";

export default function RouteError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const { reset } = useQueryErrorResetBoundary();
  useEffect(() => {
    console.error(
      "Lume route error",
      error instanceof Error ? error.name : "UnknownError",
    );
  }, [error]);
  return (
    <StatusPage
      code="Algo deu errado"
      title="Vamos tentar de novo?"
      description="Não foi possível carregar esta página. Tente novamente ou volte ao início."
      alert
      onRetry={() => {
        reset();
        retry();
      }}
    />
  );
}
