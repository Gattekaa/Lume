import type { PlayerActions } from "@/components/player-controls";
import type { Participant } from "../../../shared/protocol";

export type PresentationState = {
  presenter?: Participant;
  presenterId: string | null;
  isSelfPresenting: boolean;
  isOwner: boolean;
  hasRequested: boolean;
  isConnected: boolean;
  supportsCapture: boolean;
  isBusy: boolean;
};

export function getPresentationLabel(state: PresentationState) {
  if (state.isBusy) return "Abrindo compartilhamento…";
  if (state.isOwner || state.isSelfPresenting) return "Compartilhar tela";
  if (state.hasRequested) return "Aguardando autorização";
  return "Pedir para apresentar";
}

export function getPresentationPlaceholder(state: PresentationState) {
  if (state.presenter) {
    if (state.isSelfPresenting) {
      return {
        title: "Você pode apresentar.",
        description: "Compartilhe uma aba, janela ou tela inteira.",
      };
    }
    return {
      title: `${state.presenter.name} vai apresentar.`,
      description: "Aguardando a transmissão começar.",
    };
  }
  return {
    title: "Compartilhe sua tela.",
    description: state.hasRequested
      ? "Pedido enviado. Aguarde a autorização do anfitrião."
      : "Mostre o que está vendo para as outras pessoas da sala.",
  };
}

export function canStartPresentation(state: PresentationState) {
  return (
    state.isConnected &&
    state.supportsCapture &&
    (!state.presenterId || state.isSelfPresenting)
  );
}

export function getPresentationControl(
  state: PresentationState,
  options: {
    hasLocalCapture: boolean;
    onStop: () => void;
  },
): PlayerActions["presentation"] {
  if (state.isSelfPresenting && options.hasLocalCapture) {
    return {
      label: "Parar tela",
      stopping: true,
      disabled: state.isBusy,
      onClick: options.onStop,
    };
  }
  return undefined;
}
