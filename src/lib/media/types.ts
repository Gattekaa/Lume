import type { Socket } from "socket.io-client";
import type {
  ClientEvents,
  RoomState,
  ServerEvents,
  Signal,
} from "../../../shared/protocol";
import type { PlaybackPreferences } from "../media-quality";
export type RoomSocket = Socket<ServerEvents, ClientEvents>;
export type Wire = Omit<Signal, "to"> & { from: string };
export type Peer = {
  generation: string;
  remoteGeneration: string | null;
  pc: RTCPeerConnection;
  makingOffer: boolean;
  ignoreOffer: boolean;
  settingAnswer: boolean;
  started: boolean;
  operations: Promise<void>;
  candidates: RTCIceCandidateInit[];
  timer?: ReturnType<typeof setTimeout>;
  reconnectTimer?: ReturnType<typeof setTimeout>;
  channel?: RTCDataChannel;
  streams: Map<string, MediaStream>;
  remoteScreen: string | null;
  remoteMic: string | null;
  senders: Map<string, RTCRtpSender>;
  syncTracks: () => void;
  bytes: number;
  timestamp: number;
  requested: PlaybackPreferences;
  preferenceVersion: number;
  appliedPreferenceVersion: number;
  screenSource: MediaStreamTrack | null;
};
export interface VideoMetrics {
  width: number;
  height: number;
  fps?: number;
}
export type MediaProps = {
  socket: RoomSocket | null;
  room: RoomState | null;
  roomSnapshot: { current: RoomState | null };
  selfId: string;
};
