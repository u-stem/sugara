import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PresenceUser } from "@/lib/hooks/use-trip-sync";
import { queryKeys } from "@/lib/query-keys";
import { useTripRealtime } from "./use-trip-realtime";

const mockUseSession = vi.fn();
vi.mock("@/lib/auth-client", () => ({ useSession: () => mockUseSession() }));

const mockUpdatePresence = vi.fn();
const mockUseTripSync = vi.fn();
vi.mock("@/lib/hooks/use-trip-sync", () => ({
  useTripSync: (...args: unknown[]) => mockUseTripSync(...args),
}));

vi.mock("@/lib/hooks/use-reaction", () => ({
  buildReactionUser: () => null,
  useReaction: () => ({
    reactions: [],
    sendReaction: vi.fn(),
    removeReaction: vi.fn(),
    cooldown: false,
  }),
}));

type MutationCallbackArgs = { invalidateTrip: () => Promise<void> };
const mockUseTripMutationCallbacks = vi.fn<(args: MutationCallbackArgs) => void>();
vi.mock("@/lib/hooks/use-trip-mutation-callbacks", () => ({
  useTripMutationCallbacks: (args: MutationCallbackArgs) => {
    mockUseTripMutationCallbacks(args);
    return { onMutate: vi.fn(), onCacheWritten: vi.fn() };
  },
}));

type Args = Parameters<typeof useTripRealtime>[0];

const baseArgs: Args = {
  tripId: "trip-1",
  pollId: undefined,
  shareChannelKey: null,
  currentDayId: "day-1",
  currentPatternId: "pattern-1",
  isPollSelected: false,
};

function presenceUser(userId: string): PresenceUser {
  return { userId, name: userId, dayId: "day-1", patternId: null };
}

function renderRealtime(args: Partial<Args> = {}, presence: PresenceUser[] = []) {
  mockUseTripSync.mockReturnValue({
    presence,
    isConnected: true,
    updatePresence: mockUpdatePresence,
    broadcastChange: vi.fn(),
    channel: null,
  });
  const queryClient = new QueryClient();
  const invalidate = vi.spyOn(queryClient, "invalidateQueries").mockResolvedValue();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const hook = renderHook((props: Args) => useTripRealtime(props), {
    wrapper,
    initialProps: { ...baseArgs, ...args },
  });
  return { invalidate, ...hook };
}

describe("useTripRealtime", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  function signIn() {
    mockUseSession.mockReturnValue({ data: { user: { id: "me", name: "Me", image: null } } });
  }

  it("announces the day and pattern the user is looking at", () => {
    signIn();
    const { rerender } = renderRealtime();
    expect(mockUpdatePresence).toHaveBeenLastCalledWith("day-1", "pattern-1");

    rerender({ ...baseArgs, currentDayId: "day-2", currentPatternId: "pattern-9" });
    expect(mockUpdatePresence).toHaveBeenLastCalledWith("day-2", "pattern-9");
    expect(mockUpdatePresence).toHaveBeenCalledTimes(2);
  });

  it("announces the poll while the poll is selected", () => {
    signIn();
    renderRealtime({ currentDayId: null, currentPatternId: null, isPollSelected: true });
    expect(mockUpdatePresence).toHaveBeenCalledTimes(1);
    expect(mockUpdatePresence).toHaveBeenCalledWith("poll", null);
  });

  it("announces nothing while neither a day nor the poll is showing", () => {
    signIn();
    renderRealtime({ currentDayId: null, currentPatternId: null, isPollSelected: false });
    expect(mockUpdatePresence).not.toHaveBeenCalled();
  });

  it("leaves the signed-in user out of the presence list", () => {
    signIn();
    const { result } = renderRealtime({}, [presenceUser("me"), presenceUser("other")]);
    expect(result.current.otherPresence.map((u) => u.userId)).toEqual(["other"]);
  });

  it("joins the channel as the signed-in user with the share channel key", () => {
    signIn();
    renderRealtime({ shareChannelKey: "share-key" });
    expect(mockUseTripSync).toHaveBeenLastCalledWith(
      "trip-1",
      { id: "me", name: "Me", image: null },
      expect.any(Function),
      "share-key",
    );
  });

  it("joins without a user and keeps the whole presence list when signed out", () => {
    mockUseSession.mockReturnValue({ data: null });
    const { result } = renderRealtime({}, [presenceUser("other")]);
    expect(mockUseTripSync).toHaveBeenLastCalledWith("trip-1", null, expect.any(Function), null);
    expect(result.current.otherPresence).toHaveLength(1);
  });

  it("refetches the trip, and the poll when there is one, on a sync", async () => {
    signIn();
    const { invalidate } = renderRealtime({ pollId: "poll-1" });
    await mockUseTripMutationCallbacks.mock.lastCall?.[0].invalidateTrip();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.trips.detail("trip-1") });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.polls.detail("poll-1") });
  });

  it("refetches only the trip when there is no poll", async () => {
    signIn();
    const { invalidate } = renderRealtime();
    const onSync = mockUseTripSync.mock.lastCall?.[2] as () => Promise<void>;
    await onSync();
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.trips.detail("trip-1") });
  });
});
