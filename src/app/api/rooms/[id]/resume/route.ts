import { runHttpRoute } from "../../../../../../server/http/route-handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  return runHttpRoute((handlers) => handlers.resumeRoom(request, id));
}
