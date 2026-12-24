"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo } from "react";
import { useSession } from "@/lib/auth-client";
import { buildReactionUser, useReaction } from "@/lib/hooks/use-reaction";
import { useTripMutationCallbacks } from "@/lib/hooks/use-trip-mutation-callbacks";
import { useTripSync } from "@/lib/hooks/use-trip-sync";
import { queryKeys } from "@/lib/query-keys";

/**
 * Wires the trip detail page to its realtime channel: presence, reactions,
 * and the post-mutation callbacks that refetch and broadcast to other clients.
 */
export function useTripRealtime({
  tripId,
  pollId,
  shareChannelKey,
  currentDayId,
  currentPatternId,
  isPollSelected,
}: {
  tripId: string;
  pollId: string | undefined;
  shareChannelKey: string | null | undefined;
  currentDayId: string | null;
  currentPatternId: string | null;
  isPollSelected: boolean;
}) {
  const { data: session } = useSession();
  const queryClient = useQueryClient();

  const invalidateTrip = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.trips.detail(tripId) });
    if (pollId) {
      await queryClient.invalidateQueries({ queryKey: queryKeys.polls.detail(pollId) });
    }
  }, [queryClient, tripId, pollId]);

  const syncUser = useMemo(
    () =>
      session?.user
        ? { id: session.user.id, name: session.user.name, image: session.user.image }
        : null,
    [session?.user?.id, session?.user?.name, session?.user?.image],
  );
  const { presence, isConnected, updatePresence, broadcastChange, channel } = useTripSync(
    tripId,
    syncUser,
    invalidateTrip,
    shareChannelKey,
  );

  const reactionUser = useMemo(
    () => (session?.user ? buildReactionUser(session) : null),
    [session?.user?.id, session?.user?.name, session?.user?.image],
  );
  const { reactions, sendReaction, removeReaction, cooldown } = useReaction(channel, reactionUser);

  // Mutation callbacks: refetch + broadcast to other clients (see hook for
  // why mutations that write the cache skip the refetch, #123 / #155 / #166)
  const mutationCallbacks = useTripMutationCallbacks({ tripId, invalidateTrip, broadcastChange });

  // Exclude self from presence display
  const otherPresence = useMemo(
    () => (session?.user ? presence.filter((u) => u.userId !== session.user.id) : presence),
    [presence, session?.user],
  );

  useEffect(() => {
    if (currentDayId) {
      updatePresence(currentDayId, currentPatternId);
    } else if (isPollSelected) {
      updatePresence("poll", null);
    }
  }, [currentDayId, currentPatternId, isPollSelected, updatePresence]);

  return {
    otherPresence,
    isConnected,
    reactions,
    sendReaction,
    removeReaction,
    cooldown,
    ...mutationCallbacks,
  };
}
