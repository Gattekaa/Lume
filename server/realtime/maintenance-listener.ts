import { databaseConnectionString } from "../connection-string.js";
import { Client } from "pg";
import { uuidSchema } from "../security.js";
import { MAINTENANCE_CHANNEL } from "../rooms/events.js";

/** LISTEN requires a direct/session connection, independent of the query pool. */
export async function listenForRoomMaintenance(options: {
  databaseUrl: string;
  onRoomChanged: (roomId: string) => void;
  onFailure: (error: unknown) => void;
}) {
  let client: Client | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let connecting: Promise<void> | undefined;
  let stopped = false;

  function reconnect(error: unknown) {
    if (stopped || retry) return;
    options.onFailure(error);
    retry = setTimeout(() => {
      retry = undefined;
      connecting = connect().catch(reconnect);
    }, 1000);
    retry.unref();
  }

  async function connect() {
    const connection = new Client({
      connectionString: databaseConnectionString(options.databaseUrl),
      connectionTimeoutMillis: 10000,
    });
    let lost = false;
    function disconnected(error: unknown) {
      if (lost) return;
      lost = true;
      if (client === connection) client = undefined;
      void connection.end().catch(() => {});
      reconnect(error);
    }
    connection.on("error", disconnected);
    connection.on("end", () =>
      disconnected(new Error("Maintenance connection closed")),
    );
    connection.on("notification", (notification) => {
      if (notification.channel !== MAINTENANCE_CHANNEL || stopped) return;
      const parsed = uuidSchema.safeParse(notification.payload);
      if (parsed.success) options.onRoomChanged(parsed.data);
    });
    try {
      await connection.connect();
      // The identifier is fixed application code, never interpolated request data.
      await connection.query('LISTEN "lume_maintenance"');
      if (stopped) {
        await connection.end();
        return;
      }
      client = connection;
    } catch (error) {
      connection.removeAllListeners("end");
      await connection.end().catch(() => {});
      throw error;
    }
  }

  try {
    await connect();
  } catch (error) {
    stopped = true;
    clearTimeout(retry);
    throw error;
  }
  return async function close() {
    stopped = true;
    clearTimeout(retry);
    await connecting;
    await client?.end();
  };
}
