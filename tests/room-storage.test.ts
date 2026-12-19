import assert from "node:assert/strict";
import { test } from "node:test";
import { recalled, recallJoinedInvite } from "../src/lib/api/room-storage";

test("denied browser storage behaves as missing room access", (context) => {
  const original = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  );
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    get() {
      throw new DOMException("Storage denied", "SecurityError");
    },
  });
  context.after(() => {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  });
  assert.equal(recalled("room"), null);
  assert.equal(recallJoinedInvite("invite"), null);
});

test("stored access must have the public capability shape before it can be resumed", (context) => {
  const original = Object.getOwnPropertyDescriptor(
    globalThis,
    "sessionStorage",
  );
  let saved: string | null = null;
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: { getItem: () => saved },
  });
  context.after(() => {
    if (original) Object.defineProperty(globalThis, "sessionStorage", original);
    else Reflect.deleteProperty(globalThis, "sessionStorage");
  });
  const access = {
    roomId: "room",
    participantId: "participant",
    token: "capability",
    role: "guest",
  };
  saved = JSON.stringify(access);
  assert.deepEqual(recalled("room"), access);
  saved = JSON.stringify({ ...access, role: "admin" });
  assert.equal(recalled("room"), null);
  saved = "{broken";
  assert.equal(recalled("room"), null);
  saved = JSON.stringify({ roomId: "room" });
  assert.equal(recalled("room"), null);
});
