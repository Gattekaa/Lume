import { ImageResponse } from "next/og";
import { BrandMark } from "@/components/brand-mark";
import { site } from "@/lib/seo";

export const alt = "Lume — Uma sala. Só vocês. Tela, voz e chat, sem cadastro.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div tw="flex h-full w-full flex-col justify-between bg-[#101315] px-16 pt-14 pb-11 text-[#e8ecee]">
        <div tw="flex items-center">
          <BrandMark width={52} height={39} color="#b1cbb8" />
          <div tw="ml-[18px] flex text-[44px] tracking-[-2px]">
            Lume<span tw="text-[#b1cbb8]">.</span>
          </div>
        </div>
        <div tw="flex flex-col text-[104px] tracking-[-5px] leading-[1.05]">
          <span>Uma sala.</span>
          <span tw="text-[#b1cbb8]">Só vocês.</span>
        </div>
        <div tw="flex justify-between border-t border-[#30383c] pt-7 text-[24px] text-[#a2acb3]">
          <span>Tela, voz e chat. Sem cadastro.</span>
          <span>{new URL(site.url).host}</span>
        </div>
      </div>
    ),
    size,
  );
}
