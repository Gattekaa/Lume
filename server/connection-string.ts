/** Make the driver's current TLS verification behavior explicit. */
export function databaseConnectionString(value: string) {
  const url = new URL(value);
  if (
    url.searchParams.get("sslmode") === "require" &&
    url.searchParams.get("uselibpqcompat") !== "true"
  ) {
    url.searchParams.set("sslmode", "verify-full");
  }
  return url.href;
}
