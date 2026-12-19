import { runHttpRoute } from "../../../../server/http/route-handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return runHttpRoute((handlers) => handlers.createRoom(request));
}
