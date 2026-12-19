import { httpErrorResponse } from "./errors";
import { createHttpHandlers } from "./routes";
import { getHttpServices } from "./services";

type HttpHandlers = ReturnType<typeof createHttpHandlers>;

export async function runHttpRoute(
  handle: (handlers: HttpHandlers) => Promise<Response>,
) {
  try {
    return await handle(createHttpHandlers(await getHttpServices()));
  } catch (error) {
    return httpErrorResponse(error);
  }
}
