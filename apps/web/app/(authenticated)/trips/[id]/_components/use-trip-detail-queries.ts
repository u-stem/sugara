"use client";

import type { BookmarkListResponse, PollDetailResponse, TripResponse } from "@sugara/shared";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { useAuthRedirect } from "@/lib/hooks/use-auth-redirect";
import { QUERY_CONFIG } from "@/lib/query-config";
import { queryKeys } from "@/lib/query-keys";

/** Server state the trip detail page renders from: the trip and its date poll. */
export function useTripDetailQueries(tripId: string) {
  const {
    data: trip,
    isLoading,
    error: queryError,
  } = useQuery({
    queryKey: queryKeys.trips.detail(tripId),
    queryFn: () => api<TripResponse>(`/api/trips/${tripId}`),
  });
  useAuthRedirect(queryError);
  const pollId = trip?.poll?.id;
  const { isLoading: isPollLoading, data: pollData } = useQuery({
    queryKey: queryKeys.polls.detail(pollId ?? ""),
    queryFn: () => api<PollDetailResponse>(`/api/polls/${pollId}`),
    enabled: !!pollId,
  });

  // Prefetch bookmark lists so BookmarkPanel renders instantly on tab switch
  useQuery({
    queryKey: queryKeys.bookmarks.lists(),
    queryFn: () => api<BookmarkListResponse[]>("/api/bookmark-lists"),
    ...QUERY_CONFIG.stable,
  });

  return { trip, pollId, pollData, queryError, isLoading, isPollLoading };
}
