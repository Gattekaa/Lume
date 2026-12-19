import { httpErrorResponse } from "./errors.js";
import { createHttpHandlers } from "./routes.js";
import { getHttpServices } from "./services.js";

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
