import { ImageResponse } from "next/og";
import { BrandMark } from "@/components/brand-mark";
import { site } from "@/lib/seo";

export const alt = "Lume — Uma sala. Só vocês. Tela, voz e chat, sem cadastro.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#101315",
          color: "#e8ecee",
          padding: "56px 64px 44px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
          <BrandMark style={{ width: 52, height: 39, color: "#b1cbb8" }} />
          <div style={{ display: "flex", fontSize: 44, letterSpacing: -2 }}>
            Lume<span style={{ color: "#b1cbb8" }}>.</span>
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: 104,
            letterSpacing: -5,
            lineHeight: 1.05,
          }}
        >
          <span>Uma sala.</span>
          <span style={{ color: "#b1cbb8" }}>Só vocês.</span>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderTop: "1px solid #30383c",
            paddingTop: 28,
            fontSize: 24,
            color: "#a2acb3",
          }}
        >
          <span>Tela, voz e chat. Sem cadastro.</span>
          <span>{new URL(site.url).host}</span>
        </div>
      </div>
    ),
    size,
  );
}
