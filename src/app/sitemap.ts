import type { MetadataRoute } from "next";
import { site } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  if (process.env.VERCEL_ENV === "preview") return [];

  return ["/", "/extension"].map((path) => ({
    url: new URL(path, site.url).href,
  }));
}
