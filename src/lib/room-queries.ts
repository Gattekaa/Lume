"use client";
import { useCallback, useEffect, useState, type SetStateAction } from "react";
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  api,
  ApiError,
  recalled,
  remember,
  recallJoinedInvite,
  rememberJoinedInvite,
} from "./api";
import type {
  CreateResult,
  JoinResult,
  RoomState,
} from "../../shared/protocol";

export const roomKeys = {
  access: (id: string) => ["room-access", id] as const,
  state: (id: string) => ["room-state", id] as const,
};

export function useEnterRoom(invite?: string) {
  return useMutation({
    mutationKey: ["enter-room", invite ?? "new"],
    retry: false,
    mutationFn: async (): Promise<JoinResult> => {
      if (invite) {
        const saved = recallJoinedInvite(invite);
        if (saved) {
          const member = saved;
          return api<JoinResult>(`/rooms/${member.roomId}/resume`, {
            token: member.token,
          });
        }
      }
      const result = invite
        ? await api<JoinResult>(
            `/invites/${encodeURIComponent(invite)}/join`,
            {},
          )
        : await api<CreateResult>("/rooms", {});
      remember(result, "invite" in result ? String(result.invite) : undefined);
      if (invite) rememberJoinedInvite(invite, result);
      return result;
    },
  });
}

export function useRoomAccess(id: string, enabled = true) {
  const [local, setLocal] = useState<{
    readyFor: string | null;
    member: JoinResult | null;
  }>({ readyFor: null, member: null });
  useEffect(() => {
    setLocal({ readyFor: id, member: recalled(id) });
  }, [id]);
  const member = local.member;
  const query = useQuery({
    queryKey: [...roomKeys.access(id), local.member?.participantId ?? null],
    enabled: enabled && local.readyFor === id && !!local.member,
    queryFn: member
      ? ({ signal }) =>
          api<JoinResult>(
            `/rooms/${encodeURIComponent(id)}/resume`,
            { token: member.token },
            { signal },
          )
      : skipToken,
    staleTime: Infinity,
    gcTime: 0,
    throwOnError: (error) => error instanceof ApiError && error.status >= 500,
  });
  return {
    ...query,
    missing: enabled && local.readyFor === id && !local.member,
  };
}

/** WebSocket events are the source; React Query owns the subscribed room cache. */
export function useRoomState(id: string) {
  const client = useQueryClient();
  const query = useQuery<RoomState | null>({
    queryKey: roomKeys.state(id),
    queryFn: skipToken,
    initialData: null,
    staleTime: Infinity,
    gcTime: 0,
  });
  const update = useCallback(
    (value: SetStateAction<RoomState | null>) => {
      client.setQueryData<RoomState | null>(roomKeys.state(id), (previous) =>
        typeof value === "function" ? value(previous ?? null) : value,
      );
    },
    [client, id],
  );
  return [query.data ?? null, update] as const;
}
