/**
 * Regression tests for the stale-refetch clobber (#155) on candidate add and
 * assign. The panel is wired to a real QueryClient and the real
 * post-mutation callbacks, and the trip GET always answers with the
 * pre-mutation snapshot, so any refetch visibly reverts the change.
 */
import type {
  CandidateResponse,
  DayResponse,
  ScheduleResponse,
  TripResponse,
} from "@sugara/shared";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SelectionProvider } from "@/lib/hooks/selection-context";
import { MobileContext } from "@/lib/hooks/use-is-mobile";
import { useTripMutationCallbacks } from "@/lib/hooks/use-trip-mutation-callbacks";
import { queryKeys } from "@/lib/query-keys";
import { SETTLE_DELAY_MS } from "@/lib/trip-fetch";
import messages from "@/messages/ja.json";

const mockApi = vi.fn();
vi.mock("@/lib/api", () => ({
  api: (...args: unknown[]) => mockApi(...args),
  ApiError: class ApiError extends Error {},
}));
vi.mock("sonner");
vi.mock("@/components/places-autocomplete-input", () => ({
  PlacesAutocompleteInput: ({ id, name, defaultValue }: Record<string, string>) => (
    <input id={id} name={name} defaultValue={defaultValue} />
  ),
}));
vi.mock("@/lib/hooks/use-ogp-autofill", () => ({
  useOgpAutofill: () => ({ onUrlsChange: vi.fn(), titleSuggestion: null }),
}));

import { toast } from "sonner";
import { CandidatePanel } from "./candidate-panel";

const TRIP_ID = "trip-1";
const DETAIL_KEY = queryKeys.trips.detail(TRIP_ID);

function makeSchedule(overrides: Partial<ScheduleResponse> = {}): ScheduleResponse {
  return {
    id: "s1",
    name: "Schedule",
    category: "sightseeing",
    color: "blue",
    urls: [],
    sortOrder: 0,
    updatedAt: "2026-06-13T00:00:00.000Z",
    ...overrides,
  };
}

function makeCandidate(overrides: Partial<CandidateResponse> = {}): CandidateResponse {
  return {
    ...makeSchedule({ id: "c1", name: "Candidate" }),
    likeCount: 0,
    hmmCount: 0,
    myReaction: null,
    ...overrides,
  };
}

function makeDay(n: number, schedules: ScheduleResponse[]): DayResponse {
  return {
    id: `d${n}`,
    dayNumber: n,
    date: `2026-06-1${n}`,
    patterns: [{ id: `p${n}`, label: "Default", isDefault: true, sortOrder: 0, schedules }],
  };
}

function makeTrip(): TripResponse {
  return {
    id: TRIP_ID,
    title: "Test Trip",
    destination: "Tokyo",
    startDate: "2026-06-11",
    endDate: "2026-06-12",
    status: "planned",
    coverImageUrl: null,
    coverImagePosition: 50,
    shareChannelKey: null,
    currency: "JPY",
    role: "owner",
    days: [makeDay(1, [makeSchedule({ id: "s1", sortOrder: 3 })]), makeDay(2, [])],
    candidates: [makeCandidate({ id: "c1", name: "Candidate" })],
    scheduleCount: 2,
    expenseCount: 0,
    memberCount: 1,
    poll: null,
    mapsEnabled: false,
  };
}

const selection: ComponentProps<typeof SelectionProvider>["value"] = {
  selectionTarget: null,
  selectedIds: new Set<string>(),
  enter: vi.fn(),
  exit: vi.fn(),
  toggle: vi.fn(),
  selectAll: vi.fn(),
  deselectAll: vi.fn(),
  batchAssign: vi.fn(),
  batchUnassign: vi.fn(),
  batchDeleteOpen: false,
  setBatchDeleteOpen: vi.fn(),
  batchDelete: vi.fn(),
  batchDuplicateCandidates: vi.fn(),
  batchDuplicateSchedules: vi.fn(),
  batchLoading: false,
  canEnter: true,
};

const fetchTrip = vi.fn();
const fetchLogs = vi.fn();
const broadcastChange = vi.fn();

function Harness({ queryClient, addOpen }: { queryClient: QueryClient; addOpen: boolean }) {
  // The page keeps rendering while the cache entry is gone, as with an
  // eviction during the round-trip.
  const { data: trip = makeTrip() } = useQuery<TripResponse>({
    queryKey: DETAIL_KEY,
    queryFn: fetchTrip,
  });
  useQuery({ queryKey: queryKeys.trips.activityLogs(TRIP_ID), queryFn: fetchLogs });
  const { onMutate, onCacheWritten } = useTripMutationCallbacks({
    tripId: TRIP_ID,
    invalidateTrip: () => queryClient.invalidateQueries({ queryKey: DETAIL_KEY }),
    broadcastChange,
  });
  return (
    <CandidatePanel
      tripId={TRIP_ID}
      candidates={trip.candidates}
      currentDayId="d1"
      currentPatternId="p1"
      days={trip.days}
      onRefresh={onMutate}
      onCacheWritten={onCacheWritten}
      addDialogOpen={addOpen}
      onAddDialogOpenChange={vi.fn()}
    />
  );
}

let activeClient: QueryClient | undefined;

function renderPanel({ isMobile = false, addOpen = false } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
  });
  activeClient = queryClient;
  queryClient.setQueryData(DETAIL_KEY, makeTrip());
  queryClient.setQueryData(queryKeys.trips.activityLogs(TRIP_ID), []);
  render(
    <NextIntlClientProvider locale="ja" messages={messages}>
      <QueryClientProvider client={queryClient}>
        <MobileContext.Provider value={isMobile}>
          <SelectionProvider value={selection}>
            <Harness queryClient={queryClient} addOpen={addOpen} />
          </SelectionProvider>
        </MobileContext.Provider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return queryClient;
}

function readTrip(queryClient: QueryClient): TripResponse {
  const trip = queryClient.getQueryData<TripResponse>(DETAIL_KEY);
  if (!trip) throw new Error("trip cache missing");
  return trip;
}

const other = makeCandidate({ id: "c9", name: "Other", sortOrder: 9 });

// A refetch carrying another member's change is in flight; it never settles on
// its own. Later GETs carry that change but still lag behind our mutation.
function startRefetchForOtherChange(queryClient: QueryClient) {
  fetchTrip.mockReturnValueOnce(new Promise<TripResponse>(() => {}));
  fetchTrip.mockImplementation(async () => ({
    ...makeTrip(),
    scheduleCount: 3,
    candidates: [...makeTrip().candidates, other],
  }));
  void queryClient.invalidateQueries({ queryKey: DETAIL_KEY, exact: true });
}

async function assign(isMobile: boolean) {
  const trigger = screen.getByRole("button", { name: "Candidateのメニュー" });
  if (isMobile) fireEvent.click(trigger);
  // Radix menus open on pointerdown / Enter, not on a synthetic click.
  else fireEvent.keyDown(trigger, { key: "Enter" });
  fireEvent.click(await screen.findByText(messages.candidateItem.addToSchedule));
  if (isMobile) {
    fireEvent.click(await screen.findByRole("button", { name: messages.dayPicker.confirm }));
  }
}

async function add() {
  const name = await waitFor(() => {
    const input = document.querySelector<HTMLInputElement>("#candidate-name");
    if (!input) throw new Error("add dialog not loaded");
    return input;
  });
  fireEvent.change(name, { target: { value: "New" } });
  fireEvent.click(screen.getByRole("button", { name: messages.schedule.add }));
}

beforeEach(() => {
  vi.clearAllMocks();
  // Always the pre-mutation snapshot: a read-after-write lagged GET.
  fetchTrip.mockImplementation(async () => makeTrip());
  fetchLogs.mockResolvedValue([]);
});
afterEach(() => {
  cleanup();
  // Ends a pending follow-up GET so it can't hit the next test's mocks.
  activeClient?.clear();
});

describe.each([
  { view: "desktop", isMobile: false },
  { view: "SP", isMobile: true },
])("CandidatePanel on $view", ({ isMobile }) => {
  describe("assign", () => {
    const row = {
      ...makeSchedule({
        id: "c1",
        name: "Server name",
        sortOrder: 4,
        updatedAt: "2026-06-13T01:00:00.000Z",
      }),
      tripId: TRIP_ID,
      dayPatternId: "p1",
    };

    it("keeps the server row without refetching the trip", async () => {
      mockApi.mockResolvedValue(row);
      const queryClient = renderPanel({ isMobile });

      await assign(isMobile);

      await waitFor(() => expect(broadcastChange).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(fetchLogs).toHaveBeenCalledTimes(1));
      expect(fetchTrip).not.toHaveBeenCalled();
      const trip = readTrip(queryClient);
      expect(trip.candidates).toEqual([]);
      expect(trip.days[0].patterns[0].schedules).toEqual([
        makeSchedule({ id: "s1", sortOrder: 3 }),
        makeSchedule({
          id: "c1",
          name: "Server name",
          sortOrder: 4,
          updatedAt: "2026-06-13T01:00:00.000Z",
        }),
      ]);
      expect(trip.scheduleCount).toBe(2);
    });

    it("puts the candidate back when the request fails", async () => {
      mockApi.mockRejectedValue(new Error("boom"));
      const queryClient = renderPanel({ isMobile });

      await assign(isMobile);

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith(messages.messages.candidateAssignFailed),
      );
      expect(readTrip(queryClient)).toEqual(makeTrip());
      expect(broadcastChange).not.toHaveBeenCalled();
    });

    it("refetches when the cache was evicted during the round-trip", async () => {
      const queryClient = renderPanel({ isMobile });
      mockApi.mockImplementation(async () => {
        queryClient.removeQueries({ queryKey: DETAIL_KEY, exact: true });
        return row;
      });
      fetchTrip.mockResolvedValue({ ...makeTrip(), candidates: [] });

      await assign(isMobile);

      await waitFor(() => expect(broadcastChange).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(readTrip(queryClient).candidates).toEqual([]));
      expect(fetchTrip).toHaveBeenCalled();
      await waitFor(() =>
        expect(screen.queryByRole("button", { name: "Candidateのメニュー" })).toBeNull(),
      );
    });

    it("discards a trip GET still in flight when the response arrives", async () => {
      const queryClient = renderPanel({ isMobile });
      let resolveStale = (_: TripResponse) => {};
      mockApi.mockImplementation(async () => {
        fetchTrip.mockReturnValue(
          new Promise<TripResponse>((resolve) => {
            resolveStale = resolve;
          }),
        );
        void queryClient.invalidateQueries({ queryKey: DETAIL_KEY, exact: true });
        return row;
      });

      await assign(isMobile);
      await waitFor(() => expect(broadcastChange).toHaveBeenCalledTimes(1));
      resolveStale(makeTrip());
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(readTrip(queryClient).candidates).toEqual([]);
    });
  });

  describe("assign alongside other changes", () => {
    const row = makeSchedule({
      id: "c1",
      sortOrder: 4,
      updatedAt: "2026-06-13T01:00:00.000Z",
    });

    it.each(["before the click", "during the round-trip"])(
      "still picks up a refetch that started %s",
      async (timing) => {
        const queryClient = renderPanel({ isMobile });
        if (timing === "before the click") startRefetchForOtherChange(queryClient);
        mockApi.mockImplementation(async () => {
          if (timing === "during the round-trip") startRefetchForOtherChange(queryClient);
          return row;
        });

        await assign(isMobile);

        await waitFor(() => expect(readTrip(queryClient).candidates).toEqual([other]));
        expect(readTrip(queryClient).days[0].patterns[0].schedules).toContainEqual(row);
      },
    );

    it("still picks up an interrupted refetch when the request fails", async () => {
      const queryClient = renderPanel({ isMobile });
      startRefetchForOtherChange(queryClient);
      mockApi.mockRejectedValue(new Error("boom"));

      await assign(isMobile);

      await waitFor(() =>
        expect(readTrip(queryClient).candidates.map((c) => c.id)).toEqual(["c1", "c9"]),
      );
    });

    it("leaves other trip queries running", async () => {
      const queryClient = renderPanel({ isMobile });
      let resolveMembers = (_: string[]) => {};
      const membersKey = queryKeys.trips.members(TRIP_ID);
      const members = queryClient.fetchQuery({
        queryKey: membersKey,
        queryFn: () =>
          new Promise<string[]>((resolve) => {
            resolveMembers = resolve;
          }),
      });
      members.catch(() => {});
      mockApi.mockResolvedValue(row);

      await assign(isMobile);
      await waitFor(() => expect(broadcastChange).toHaveBeenCalledTimes(1));
      resolveMembers(["m1"]);

      await waitFor(() => expect(queryClient.getQueryData(membersKey)).toEqual(["m1"]));
    });

    it("keeps a change that succeeded meanwhile when the request fails", async () => {
      const queryClient = renderPanel({ isMobile });
      mockApi.mockImplementation(async () => {
        queryClient.setQueryData<TripResponse>(
          DETAIL_KEY,
          (old) => old && { ...old, candidates: [...old.candidates, other] },
        );
        throw new Error("boom");
      });

      await assign(isMobile);

      await waitFor(() => expect(toast.error).toHaveBeenCalled());
      const trip = readTrip(queryClient);
      expect(trip.candidates).toEqual([...makeTrip().candidates, other]);
      expect(trip.days).toEqual(makeTrip().days);
    });
  });

  describe("add", () => {
    const row = {
      ...makeSchedule({ id: "c2", name: "Server name", sortOrder: 7 }),
      tripId: TRIP_ID,
      dayPatternId: null,
    };

    it("keeps the server row without refetching the trip", async () => {
      mockApi.mockResolvedValue(row);
      const queryClient = renderPanel({ isMobile, addOpen: true });

      await add();

      await waitFor(() => expect(broadcastChange).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(fetchLogs).toHaveBeenCalledTimes(1));
      expect(fetchTrip).not.toHaveBeenCalled();
      const trip = readTrip(queryClient);
      expect(trip.candidates).toEqual([
        makeCandidate({ id: "c1", name: "Candidate" }),
        makeCandidate({ id: "c2", name: "Server name", sortOrder: 7 }),
      ]);
      expect(trip.scheduleCount).toBe(3);
    });

    it("refetches when the cache was evicted during the round-trip", async () => {
      const queryClient = renderPanel({ isMobile, addOpen: true });
      mockApi.mockImplementation(async () => {
        queryClient.removeQueries({ queryKey: DETAIL_KEY, exact: true });
        return row;
      });
      const added = makeCandidate({ id: "c2", name: "Server name", sortOrder: 7 });
      fetchTrip.mockResolvedValue({
        ...makeTrip(),
        candidates: [...makeTrip().candidates, added],
      });

      await add();

      await waitFor(() => expect(broadcastChange).toHaveBeenCalledTimes(1));
      await waitFor(() => expect(readTrip(queryClient).candidates).toContainEqual(added));
      expect(fetchTrip).toHaveBeenCalled();
      expect(await screen.findByText("Server name")).toBeDefined();
    });

    it("discards a trip GET still in flight when the response arrives", async () => {
      const queryClient = renderPanel({ isMobile, addOpen: true });
      let resolveStale = (_: TripResponse) => {};
      mockApi.mockImplementation(async () => {
        fetchTrip.mockReturnValue(
          new Promise<TripResponse>((resolve) => {
            resolveStale = resolve;
          }),
        );
        void queryClient.invalidateQueries({ queryKey: DETAIL_KEY, exact: true });
        return row;
      });

      await add();
      await waitFor(() => expect(broadcastChange).toHaveBeenCalledTimes(1));
      resolveStale(makeTrip());
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(readTrip(queryClient).candidates.map((c) => c.id)).toEqual(["c1", "c2"]);
    });

    it("still picks up a refetch that started during the round-trip", async () => {
      const queryClient = renderPanel({ isMobile, addOpen: true });
      mockApi.mockImplementation(async () => {
        startRefetchForOtherChange(queryClient);
        return row;
      });

      await add();

      await waitFor(() =>
        expect(readTrip(queryClient).candidates.map((c) => c.id)).toEqual(["c1", "c2", "c9"]),
      );
    });

    it("drops the candidate when another member deleted it during the resumed refetch", async () => {
      const queryClient = renderPanel({ isMobile, addOpen: true });
      mockApi.mockImplementation(async () => {
        startRefetchForOtherChange(queryClient);
        return row;
      });

      await add();

      await waitFor(() => expect(fetchTrip).toHaveBeenCalledTimes(2));
      await waitFor(
        () => {
          expect(fetchTrip).toHaveBeenCalledTimes(3);
          expect(readTrip(queryClient).candidates.map((c) => c.id)).toEqual(["c1", "c9"]);
        },
        { timeout: SETTLE_DELAY_MS + 1000 },
      );
      expect(readTrip(queryClient).scheduleCount).toBe(3);
    });
  });
});
