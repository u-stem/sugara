import type { TripResponse } from "@sugara/shared";
import { cleanup, screen, within } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/lib/test-utils";
import { MobileTabPanels } from "./mobile-tab-panels";
import type { MobileContentTab } from "./use-trip-detail-state";

type Props = ComponentProps<typeof MobileTabPanels>;
type SwipeTabsProps = {
  tabs: { id: MobileContentTab; label: string; badge?: number }[];
  activeTab: MobileContentTab;
  swipeEnabled: boolean;
  renderContent: (tabId: MobileContentTab) => ReactNode;
};

const mockSwipeTabs = vi.fn<(props: SwipeTabsProps) => void>();
vi.mock("@/components/sp-swipe-tabs", () => ({
  SpSwipeTabs: (props: SwipeTabsProps) => {
    mockSwipeTabs(props);
    return (
      <div data-testid="swipe-tabs">
        {props.tabs.map((tab) => (
          <div key={tab.id}>{props.renderContent(tab.id)}</div>
        ))}
      </div>
    );
  },
}));

const tabProps = {
  schedule: vi.fn(),
  candidates: vi.fn(),
  expenses: vi.fn(),
  souvenirs: vi.fn(),
  bookmarks: vi.fn(),
  activity: vi.fn(),
  map: vi.fn(),
};
function stubTab(id: keyof typeof tabProps) {
  return (props: Record<string, unknown>) => {
    tabProps[id](props);
    return <div data-testid={`tab-${id}`} />;
  };
}
vi.mock("./schedule-tab", () => ({ ScheduleTab: stubTab("schedule") }));
vi.mock("./candidate-tab", () => ({ CandidateTab: stubTab("candidates") }));
vi.mock("./expense-tab", () => ({ ExpenseTab: stubTab("expenses") }));
vi.mock("./souvenir-tab", () => ({ SouvenirTab: stubTab("souvenirs") }));
vi.mock("./bookmark-tab", () => ({ BookmarkTab: stubTab("bookmarks") }));
vi.mock("./map-tab", () => ({ MapTab: stubTab("map") }));
vi.mock("@/components/activity-log", () => ({ ActivityLog: stubTab("activity") }));

function makeUi(overrides: Partial<Props["ui"]> = {}): Props["ui"] {
  return {
    mobileTab: "schedule",
    setMobileTab: vi.fn(),
    addCandidateOpen: true,
    setAddCandidateOpen: vi.fn(),
    addExpenseOpen: true,
    setAddExpenseOpen: vi.fn(),
    addSouvenirOpen: true,
    setAddSouvenirOpen: vi.fn(),
    ...overrides,
  };
}

const defaultCandidateProps: Props["candidateProps"] = {
  tripId: "trip-1",
  candidates: [],
  currentDayId: "day-1",
  currentPatternId: "pattern-1",
  onRefresh: vi.fn(),
  onCacheWritten: vi.fn(),
};

function renderPanels(overrides: Partial<Props> = {}) {
  const props: Props = {
    ui: makeUi(),
    isLg: false,
    isLoading: false,
    tripId: "trip-1",
    canEdit: true,
    disabled: false,
    hasDays: true,
    onMutate: vi.fn(),
    // The schedule tab is stubbed, so only the identity of its props matters
    scheduleTabProps: {} as Props["scheduleTabProps"],
    candidateProps: defaultCandidateProps,
    mapProps: { tripId: "trip-1", currentDaySchedules: [], allSchedules: [], online: true },
    ...overrides,
  };
  return { props, ...renderWithIntl(<MobileTabPanels {...props} />) };
}

describe("MobileTabPanels", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("opens the add dialogs of the mobile tabs below lg", () => {
    const { props } = renderPanels({ isLg: false });
    expect(tabProps.candidates).toHaveBeenLastCalledWith(
      expect.objectContaining({ addOpen: true, onAddOpenChange: props.ui.setAddCandidateOpen }),
    );
    expect(tabProps.expenses).toHaveBeenLastCalledWith(expect.objectContaining({ addOpen: true }));
    expect(tabProps.souvenirs).toHaveBeenLastCalledWith(expect.objectContaining({ addOpen: true }));
  });

  it("keeps the add dialogs closed on lg, where the desktop layout owns them", () => {
    renderPanels({ isLg: true });
    expect(tabProps.candidates).toHaveBeenLastCalledWith(
      expect.objectContaining({ addOpen: false, onAddOpenChange: undefined }),
    );
    expect(tabProps.expenses).toHaveBeenLastCalledWith(expect.objectContaining({ addOpen: false }));
    expect(tabProps.souvenirs).toHaveBeenLastCalledWith(
      expect.objectContaining({ addOpen: false }),
    );
  });

  it("renders the schedule tab as the mobile variant", () => {
    renderPanels();
    expect(tabProps.schedule).toHaveBeenLastCalledWith(
      expect.objectContaining({ variant: "mobile" }),
    );
  });

  it("badges the candidates tab with the number of candidates", () => {
    const candidates = [{ id: "c1" }, { id: "c2" }] as TripResponse["candidates"];
    renderPanels({ candidateProps: { ...defaultCandidateProps, candidates } });
    const tabs = mockSwipeTabs.mock.lastCall?.[0].tabs ?? [];
    expect(tabs.map((tab) => tab.id)).toEqual(["schedule", "candidates", "expenses", "souvenirs"]);
    expect(tabs.find((tab) => tab.id === "candidates")?.badge).toBe(2);
    expect(tabs.filter((tab) => "badge" in tab)).toHaveLength(1);
  });

  it.each(["bookmarks", "activity", "map"] as const)(
    "renders the %s tab outside the swipe tabs with swiping off",
    (mobileTab) => {
      renderPanels({ ui: makeUi({ mobileTab }) });
      const tab = screen.getByTestId(`tab-${mobileTab}`);
      expect(within(screen.getByTestId("swipe-tabs")).queryByTestId(`tab-${mobileTab}`)).toBeNull();
      expect(tab.parentElement?.className).toContain("pb-20");
      expect(mockSwipeTabs).toHaveBeenLastCalledWith(
        expect.objectContaining({ swipeEnabled: false }),
      );
    },
  );

  it("renders nothing outside the swipe tabs for a swipeable tab", () => {
    renderPanels({ ui: makeUi({ mobileTab: "expenses" }) });
    for (const id of ["bookmarks", "activity", "map"]) {
      expect(screen.queryByTestId(`tab-${id}`)).toBeNull();
    }
    expect(mockSwipeTabs).toHaveBeenLastCalledWith(expect.objectContaining({ swipeEnabled: true }));
  });

  it("turns swiping off while the trip is loading", () => {
    renderPanels({ isLoading: true });
    expect(mockSwipeTabs).toHaveBeenLastCalledWith(
      expect.objectContaining({ swipeEnabled: false }),
    );
  });
});
