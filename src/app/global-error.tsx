"use client";
import { useEffect } from "react";
import { documentStyles } from "@/components/document-styles";
import { StatusPage } from "@/components/status-page";
import "./globals.css";

export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(
      "Lume application error",
      error instanceof Error ? error.name : "UnknownError",
    );
  }, [error]);
  return (
    <html lang="pt-BR" className={documentStyles.root}>
      <body className={documentStyles.body}>
        <StatusPage
          code="Algo deu errado"
          title="O Lume não carregou."
          description="Tente novamente para reabrir o aplicativo. Se o problema continuar, volte ao início."
          alert
          onRetry={retry}
        />
      </body>
    </html>
  );
}
