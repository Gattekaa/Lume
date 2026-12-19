import { test } from "node:test";
import assert from "node:assert/strict";
import { databaseConnectionString } from "../server/connection-string";

test("TLS normalization preserves credentials and routing without overriding explicit compatibility", () => {
  const original = new URL(
    "postgresql://user:p%40ss@db.example:5432/lume?sslmode=require&channel_binding=require",
  );
  const normalized = new URL(databaseConnectionString(original.href));
  assert.equal(normalized.searchParams.get("sslmode"), "verify-full");
  normalized.searchParams.set("sslmode", "require");
  assert.equal(normalized.href, original.href);

  for (const value of [
    "postgresql://localhost:5432/lume",
    "postgresql://db.example/lume?sslmode=verify-full",
    "postgresql://db.example/lume?sslmode=require&uselibpqcompat=true",
  ]) {
    assert.equal(databaseConnectionString(value), value);
  }
});
