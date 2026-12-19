import { site } from "@/lib/seo";

export function SiteStructuredData() {
  const url = new URL("/", site.url).href;
  const websiteId = `${url}#website`;
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": websiteId,
        name: site.name,
        url,
        description: site.description,
        inLanguage: "pt-BR",
      },
      {
        "@type": "WebApplication",
        "@id": `${url}#application`,
        name: site.name,
        url,
        description: site.description,
        inLanguage: "pt-BR",
        applicationCategory: "CommunicationApplication",
        operatingSystem: "Web",
        image: new URL("/opengraph-image", site.url).href,
        featureList: ["Compartilhamento de tela", "Conversa por voz", "Chat"],
        isPartOf: { "@id": websiteId },
      },
    ],
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}
