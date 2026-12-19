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
  if (state.isBusy)
    return state.isOwner || state.isSelfPresenting
      ? "Abrindo compartilhamento…"
      : "Enviando pedido…";
  if (state.isOwner || state.isSelfPresenting) return "Compartilhar tela";
  if (state.hasRequested) return "Aguardando autorização";
  return "Pedir para apresentar";
}

export function getPresentationPlaceholder(state: PresentationState) {
  if (state.hasRequested && !state.isSelfPresenting)
    return {
      title: "Pedido enviado.",
      description: "Aguarde a autorização do anfitrião para compartilhar sua tela.",
    };
  if (state.presenter) {
    if (state.isSelfPresenting) {
      return {
        title: "Sua vez de apresentar.",
        description: "Compartilhe uma aba, janela ou tela inteira.",
      };
    }
    return {
      title: `${state.presenter.name} vai apresentar.`,
      description: "Aguardando a transmissão começar.",
    };
  }
  return {
    title: state.isOwner ? "Compartilhe sua tela." : "Quer apresentar?",
    description: state.isOwner
      ? "Mostre o que está vendo para as outras pessoas da sala."
      : "Peça autorização ao anfitrião para compartilhar sua tela.",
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
  if (state.isSelfPresenting || (state.isOwner && state.presenterId)) {
    return {
      label: state.isSelfPresenting
        ? "Desistir de apresentar"
        : "Retomar controle",
      stopping: true,
      disabled: !state.isConnected || state.isBusy,
      onClick: options.onStop,
    };
  }
  return undefined;
}
