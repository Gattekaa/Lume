import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { documentStyles } from "@/components/document-styles";
import { QueryProvider } from "@/components/query-provider";
import { defaultMetadata } from "@/lib/seo";
const geist = localFont({
  src: "../../node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2",
  display: "swap",
  variable: "--font-geist",
  weight: "100 900",
});
export const metadata: Metadata = defaultMetadata;
export const viewport: Viewport = {
  themeColor: "#111315",
  colorScheme: "dark",
  viewportFit: "cover",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Browser integrations may inject root attributes (e.g. __gcrremoteframetoken)
  // before hydration. Tolerate differences on <html>; descendants remain checked.
  return (
    <html
      suppressHydrationWarning
      lang="pt-BR"
      className={`${geist.variable} ${documentStyles.root}`}
    >
      <body className={documentStyles.body}>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded-md focus:bg-accent focus:p-4 focus:text-accent-ink"
        >
          Pular para o conteúdo
        </a>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
