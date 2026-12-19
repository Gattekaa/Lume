import assert from "node:assert/strict";
import { test } from "node:test";
import { synchronizationStatus } from "../src/features/room/synchronization-status";
import type { WatchState } from "../shared/protocol";

test("room status distinguishes disconnected, idle, external playback and buffering without reviving old demo sessions", () => {
  const watch: WatchState = {
    seq: 1,
    content: "https://archive.org/details/lume-fixture",
    position: 15,
    playing: true,
    buffering: false,
    updatedAt: 1,
  };
  assert.equal(synchronizationStatus(watch, false), "Aguardando conexão");
  assert.equal(
    synchronizationStatus(undefined, true),
    "Aguardando sincronização",
  );
  assert.equal(
    synchronizationStatus({ ...watch, seq: 0 }, true),
    "Aguardando sincronização",
  );
  assert.equal(
    synchronizationStatus({ ...watch, content: "entre:test" }, true),
    "Aguardando sincronização",
  );
  assert.equal(
    synchronizationStatus(watch, true),
    "Reproduzindo no player externo",
  );
  assert.equal(
    synchronizationStatus({ ...watch, playing: false }, true),
    "Reprodução pausada",
  );
  assert.equal(
    synchronizationStatus({ ...watch, buffering: true }, true),
    "Carregando no player externo",
  );
});
