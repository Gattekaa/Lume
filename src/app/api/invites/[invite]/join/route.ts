import { runHttpRoute } from "../../../../../../server/http/route-handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ invite: string }> },
) {
  const { invite } = await context.params;
  return runHttpRoute((handlers) => handlers.joinRoom(request, invite));
}
