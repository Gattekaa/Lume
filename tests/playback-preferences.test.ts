import { test } from "node:test";
import assert from "node:assert/strict";
import { readPlaybackPreferences } from "../src/lib/media-quality";
test("peer playback messages accept known preferences and reject malformed or inherited keys", () => {
  assert.deepEqual(
    readPlaybackPreferences({
      quality: "auto",
      frameRate: "auto",
      priority: "motion",
      extra: "ignored",
    }),
    { quality: "auto", frameRate: "auto", priority: "motion" },
  );
  assert.deepEqual(
    readPlaybackPreferences({
      quality: "economy",
      frameRate: "60",
      priority: "detail",
    }),
    { quality: "economy", frameRate: "60", priority: "detail" },
  );
  for (const value of [
    null,
    [],
    {},
    "auto",
    { quality: "constructor", frameRate: "auto", priority: "motion" },
    { quality: "toString", frameRate: "auto", priority: "motion" },
    { quality: "high", frameRate: 60, priority: "motion" },
    { quality: "high", frameRate: "Infinity", priority: "motion" },
    { quality: "high", frameRate: "30", priority: "capture" },
    { quality: "high", frameRate: "30" },
  ])
    assert.equal(readPlaybackPreferences(value), null);
});
