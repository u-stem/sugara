import { cleanup, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/lib/test-utils";
import { CandidateTab } from "./candidate-tab";

const mockCandidatePanel = vi.fn();
vi.mock("@/components/candidate-panel", () => ({
  CandidatePanel: (props: Record<string, unknown>) => {
    mockCandidatePanel(props);
    return <div data-testid="candidate-panel" />;
  },
}));

function renderTab(overrides: Partial<ComponentProps<typeof CandidateTab>> = {}) {
  return renderWithIntl(
    <CandidateTab
      tripId="trip-1"
      candidates={[]}
      currentDayId="day-1"
      currentPatternId="pattern-1"
      onRefresh={vi.fn()}
      onCacheWritten={vi.fn()}
      addOpen={false}
      onAddOpenChange={vi.fn()}
      {...overrides}
    />,
  );
}

describe("CandidateTab", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders a non-draggable candidate panel for the current day and pattern", () => {
    renderTab({ addOpen: true });
    expect(screen.getByTestId("candidate-panel")).toBeDefined();
    expect(mockCandidatePanel).toHaveBeenCalledWith(
      expect.objectContaining({
        tripId: "trip-1",
        currentDayId: "day-1",
        currentPatternId: "pattern-1",
        draggable: false,
        addDialogOpen: true,
      }),
    );
  });

  it("shows the unavailable message while the trip has no day yet", () => {
    renderTab({ currentDayId: null, currentPatternId: null });
    expect(screen.queryByTestId("candidate-panel")).toBeNull();
    expect(screen.getByText("日程が確定すると候補を利用できます")).toBeDefined();
  });
});
