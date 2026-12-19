import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canStartPresentation,
  getPresentationControl,
  getPresentationLabel,
  getPresentationPlaceholder,
  type PresentationState,
} from "../src/features/room/presentation-model";

function state(overrides: Partial<PresentationState> = {}): PresentationState {
  return {
    presenterId: null,
    isSelfPresenting: false,
    isOwner: false,
    hasRequested: false,
    isConnected: true,
    supportsCapture: true,
    isBusy: false,
    ...overrides,
  };
}

const controls = {
  hasLocalCapture: false,
  onStop() {},
};

test("guests request permission and wait without receiving an enabled duplicate action", () => {
  assert.equal(getPresentationLabel(state()), "Pedir para apresentar");
  assert.equal(
    getPresentationLabel(state({ isBusy: true })),
    "Enviando pedido…",
  );
  const waiting = state({ hasRequested: true });
  assert.equal(getPresentationControl(waiting, controls), undefined);
  assert.equal(getPresentationLabel(waiting), "Aguardando autorização");
  assert.equal(getPresentationPlaceholder(waiting).title, "Pedido enviado.");
  assert.match(getPresentationPlaceholder(waiting).description, /Aguarde/);
  const granted = state({
    hasRequested: true,
    isSelfPresenting: true,
    presenterId: "guest",
  });
  assert.equal(
    getPresentationControl(granted, controls)?.label,
    "Desistir de apresentar",
  );
  assert.equal(getPresentationLabel(granted), "Compartilhar tela");
});

test("a presenter identity blocks capture even before its participant metadata arrives", () => {
  const watching = state({ presenterId: "someone-else" });
  assert.equal(canStartPresentation(watching), false);
  assert.equal(getPresentationControl(watching, controls), undefined);
  assert.equal(canStartPresentation(state({ isConnected: false })), false);
  assert.equal(canStartPresentation(state({ supportsCapture: false })), false);
});

test("the stage owns capture entry while an active capture always retains its stop control", () => {
  assert.equal(
    getPresentationControl(state({ isOwner: true }), {
      ...controls,
    }),
    undefined,
  );
  const sharing = getPresentationControl(
    state({ isSelfPresenting: true, presenterId: "self" }),
    {
      ...controls,
      hasLocalCapture: true,
    },
  );
  assert.equal(sharing?.stopping, true);
  assert.equal(sharing?.onClick, controls.onStop);
});

test("owners can reclaim a guest slot before capture and guests can release their own grant", () => {
  const owner = state({ isOwner: true, presenterId: "guest" });
  const reclaim = getPresentationControl(owner, controls);
  assert.equal(reclaim?.label, "Retomar controle");
  assert.equal(reclaim?.onClick, controls.onStop);
  assert.equal(reclaim?.disabled, false);
  assert.equal(
    getPresentationControl({ ...owner, isConnected: false }, controls)?.disabled,
    true,
  );
  assert.equal(
    getPresentationControl({ ...owner, isBusy: true }, controls)?.disabled,
    true,
  );
  const guest = state({ presenterId: "guest", isSelfPresenting: true });
  assert.equal(
    getPresentationControl(guest, controls)?.label,
    "Desistir de apresentar",
  );
  assert.equal(
    getPresentationControl(state({ presenterId: "someone-else" }), controls),
    undefined,
  );
});
