"use client";
import { useEffect } from "react";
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
    <html lang="pt-BR" style={{ colorScheme: "dark" }}>
      <body
        style={{
          margin: 0,
          fontFamily: "Arial, sans-serif",
          background: "#111315",
          color: "#edf0f2",
        }}
      >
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
