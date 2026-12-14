import type { TripResponse } from "@sugara/shared";
import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/lib/test-utils";
import { ScheduleTab, type ScheduleTabProps } from "./schedule-tab";
import { POLL_DAY_INDEX } from "./use-trip-detail-state";

const mockDayTimeline = vi.fn();
vi.mock("@/components/day-timeline", () => ({
  DayTimeline: (props: Record<string, unknown>) => {
    mockDayTimeline(props);
    return <div data-testid="day-timeline" />;
  },
}));
vi.mock("@/components/day-weather-editor", () => ({ DayWeatherEditor: () => null }));
vi.mock("@/components/scroll-to-top", () => ({
  ScrollToTop: () => <div data-testid="scroll-to-top" />,
}));
vi.mock("./day-memo-editor", () => ({ DayMemoEditor: () => null }));
vi.mock("./day-tabs", () => ({ DayTabs: () => <div data-testid="day-tabs" /> }));
vi.mock("./pattern-tabs", () => ({ PatternTabs: () => null }));
const mockPollTab = vi.fn();
vi.mock("./poll-tab", () => ({
  PollTab: (props: Record<string, unknown>) => {
    mockPollTab(props);
    return <div data-testid="poll-tab" />;
  },
}));

const weather: ScheduleTabProps["weather"] = {
  editingDayId: null,
  weather: { weatherType: null, weatherTypeSecondary: null, tempHigh: null, tempLow: null },
  setWeather: vi.fn(),
  saving: false,
  startEdit: vi.fn(),
  cancelEdit: vi.fn(),
  save: vi.fn(),
};
const memo: ScheduleTabProps["memo"] = {
  editingDayId: null,
  text: "",
  setText: vi.fn(),
  saving: false,
  startEdit: vi.fn(),
  cancelEdit: vi.fn(),
  save: vi.fn(),
};

const day: TripResponse["days"][number] = {
  id: "d1",
  dayNumber: 1,
  date: "2025-04-01",
  patterns: [{ id: "p1", label: "Default", isDefault: true, sortOrder: 0, schedules: [] }],
};

const patternOps: ScheduleTabProps["patternOps"] = {
  add: {
    open: false,
    setOpen: vi.fn(),
    label: "",
    setLabel: vi.fn(),
    loading: false,
    submit: vi.fn(),
  },
  rename: {
    target: null,
    setOpen: vi.fn(),
    label: "",
    setLabel: vi.fn(),
    submit: vi.fn(),
    start: vi.fn(),
  },
  deleteTarget: null,
  setDeleteTarget: vi.fn(),
  overwriteSource: null,
  setOverwriteSource: vi.fn(),
  handleDuplicate: vi.fn(),
  handleDelete: vi.fn(),
  handleOverwrite: vi.fn(),
};

function makeTrip(overrides: Partial<TripResponse> = {}): TripResponse {
  return {
    id: "trip1",
    title: "Test Trip",
    destination: "Tokyo",
    startDate: "2025-04-01",
    endDate: "2025-04-03",
    status: "planned",
    coverImageUrl: null,
    coverImagePosition: 50,
    shareChannelKey: null,
    currency: "JPY",
    role: "owner",
    days: [day],
    candidates: [],
    scheduleCount: 0,
    expenseCount: 0,
    memberCount: 1,
    poll: null,
    mapsEnabled: false,
    ...overrides,
  };
}

function renderTab(overrides: Partial<ScheduleTabProps> = {}) {
  const props: ScheduleTabProps = {
    variant: "desktop",
    isLg: true,
    trip: makeTrip(),
    tripId: "trip1",
    selectedDay: 0,
    onSelectDay: vi.fn(),
    currentDay: day,
    currentPattern: day.patterns[0] ?? null,
    currentPatternIndex: 0,
    onSelectPattern: vi.fn(),
    otherPresence: [],
    canEdit: true,
    online: true,
    onMutate: vi.fn(),
    onCacheWritten: vi.fn(),
    schedules: [],
    crossDayEntries: undefined,
    overScheduleId: null,
    overUpperHalf: false,
    onReorderSchedule: vi.fn(),
    weather,
    memo,
    patternOps,
    addScheduleOpen: true,
    onAddScheduleOpenChange: vi.fn(),
    addPollOptionOpen: false,
    onAddPollOptionOpenChange: vi.fn(),
    scheduleLimitReached: false,
    scheduleLimitMessage: "",
    onSaveToBookmark: undefined,
    ...overrides,
  };
  return { props, ...renderWithIntl(<ScheduleTab {...props} />) };
}

describe("ScheduleTab", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders the timeline of the current day and pattern", () => {
    renderTab();
    expect(screen.getByRole("tabpanel").id).toBe("day-panel-d1");
    expect(mockDayTimeline).toHaveBeenCalledWith(
      expect.objectContaining({ dayId: "d1", patternId: "p1", disabled: false }),
    );
  });

  it("uses a distinct panel id and no scroll-to-top on mobile", () => {
    renderTab({ variant: "mobile", isLg: false });
    expect(screen.getByRole("tabpanel").id).toBe("mobile-day-panel-d1");
    expect(screen.queryByTestId("scroll-to-top")).toBeNull();
  });

  it("lets only the variant matching the viewport own the add-schedule dialog", () => {
    const { props } = renderTab({ variant: "desktop", isLg: true });
    expect(mockDayTimeline).toHaveBeenLastCalledWith(
      expect.objectContaining({
        addScheduleOpen: true,
        onAddScheduleOpenChange: props.onAddScheduleOpenChange,
      }),
    );
    cleanup();

    renderTab({ variant: "mobile", isLg: true });
    expect(mockDayTimeline).toHaveBeenLastCalledWith(
      expect.objectContaining({ addScheduleOpen: false, onAddScheduleOpenChange: undefined }),
    );
  });

  it("disables the timeline for viewers and while offline", () => {
    renderTab({ canEdit: false });
    expect(mockDayTimeline).toHaveBeenLastCalledWith(expect.objectContaining({ disabled: true }));
    cleanup();

    renderTab({ online: false });
    expect(mockDayTimeline).toHaveBeenLastCalledWith(expect.objectContaining({ disabled: true }));
  });

  it("shows the poll instead of the timeline when the poll is selected", () => {
    renderTab({
      trip: makeTrip({ poll: { id: "poll-1" } as TripResponse["poll"] }),
      selectedDay: POLL_DAY_INDEX,
      currentDay: null,
      currentPattern: null,
    });
    expect(screen.getByTestId("poll-tab")).toBeDefined();
    expect(screen.queryByTestId("day-timeline")).toBeNull();
  });

  it("returns to the first day once the poll is confirmed", () => {
    const { props } = renderTab({
      trip: makeTrip({ poll: { id: "poll-1" } as TripResponse["poll"] }),
      selectedDay: POLL_DAY_INDEX,
      currentDay: null,
      currentPattern: null,
    });
    const pollProps = mockPollTab.mock.lastCall?.[0] as { onConfirmed: () => void };
    pollProps.onConfirmed();
    expect(props.onSelectDay).toHaveBeenCalledWith(0);
  });

  it("shows the scheduling status when there is no day to show", () => {
    renderTab({ trip: makeTrip({ days: [] }), currentDay: null, currentPattern: null });
    expect(screen.getByText("日程調整中")).toBeDefined();
    expect(screen.queryByTestId("day-timeline")).toBeNull();
  });
});
