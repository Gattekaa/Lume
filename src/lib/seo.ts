import type { Metadata } from "next";

export const site = {
  name: "Lume",
  title: "Lume — Compartilhe a tela e converse, sem cadastro",
  description:
    "Abra uma sala privada, compartilhe o link e esteja junto. Compartilhamento de tela, conversa por voz e chat, sem criar uma conta.",
  url: new URL(
    process.env.NEXT_PUBLIC_APP_URL || "https://trylume.vercel.app",
  ).origin,
};

const socialImage = {
  url: "/opengraph-image",
  width: 1200,
  height: 630,
  alt: "Lume — Uma sala. Só vocês. Tela, voz e chat, sem cadastro.",
};

export const noIndex = { index: false, follow: false };

export const defaultMetadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.title, template: "%s | Lume" },
  applicationName: site.name,
  description: site.description,
  referrer: "no-referrer",
  robots: noIndex,
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION },
  appleWebApp: {
    capable: true,
    title: site.name,
    statusBarStyle: "black-translucent",
  },
  openGraph: {
    type: "website",
    siteName: site.name,
    locale: "pt_BR",
    title: site.title,
    description: site.description,
    images: [socialImage],
  },
  twitter: {
    card: "summary_large_image",
    title: site.title,
    description: site.description,
    images: [socialImage],
  },
};

export function publicPageMetadata(
  path: string,
  title: string,
  description: string,
): Metadata {
  const url = new URL(path, site.url).href;
  const index = process.env.VERCEL_ENV !== "preview";

  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    robots: { index, follow: index },
    openGraph: { ...defaultMetadata.openGraph, title, description, url },
    twitter: { ...defaultMetadata.twitter, title, description },
  };
}

export function privatePageMetadata(title: string, description: string): Metadata {
  const socialTitle = `${title} | ${site.name}`;

  return {
    title,
    description,
    robots: noIndex,
    openGraph: { ...defaultMetadata.openGraph, title: socialTitle, description },
    twitter: { ...defaultMetadata.twitter, title: socialTitle, description },
  };
}
