import { createExtensionPackage } from "../../../../../server/extension/package";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    // A custom Next server may expose its internal bind address in request.url.
    const host = request.headers.get("host");
    const origin = host
      ? new URL(`${url.protocol}//${host}`).origin
      : url.origin;
    const archive = await createExtensionPackage(origin);
    return new Response(new Uint8Array(archive), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="lume-extension.zip"',
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error(
      "Lume extension download failed",
      error instanceof Error ? error.name : "UnknownError",
    );
    return Response.json(
      { error: "Não foi possível baixar a extensão. Tente novamente." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
