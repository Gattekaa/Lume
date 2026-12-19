import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { startMediaMetrics } from "../src/lib/media/metrics";
import type { Peer } from "../src/lib/media/types";

test("slow getStats never overlaps polls and a stopped poll cannot publish stale state", async (context) => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  let resolveStats!: (report: RTCStatsReport) => void;
  let reads = 0;
  let publications = 0;
  const pending = new Promise<RTCStatsReport>((resolve) => {
    resolveStats = resolve;
  });
  const peer = {
    pc: {
      getStats: () => {
        reads++;
        return pending;
      },
    },
    bytes: 0,
    timestamp: 0,
  } as unknown as Peer;
  const stop = startMediaMetrics({
    reportScreen: () => {},
    screenRef: { current: null },
    peers: { current: new Map([["guest", peer]]) },
    isDisposed: () => false,
    onMetrics: () => {
      publications++;
    },
  });
  context.mock.timers.tick(2000);
  assert.equal(reads, 1);
  context.mock.timers.tick(10000);
  assert.equal(reads, 1, "a second read waits for the previous read to finish");
  stop();
  resolveStats(new Map() as RTCStatsReport);
  await setImmediate();
  assert.equal(publications, 0);
  context.mock.timers.tick(10000);
  assert.equal(reads, 1, "stopping cancels future polls too");
});
