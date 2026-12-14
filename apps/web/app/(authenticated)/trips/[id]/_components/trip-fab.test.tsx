import { cleanup, fireEvent, screen } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithIntl } from "@/lib/test-utils";
import { TripFab } from "./trip-fab";

const mockToastError = vi.fn();
vi.mock("sonner", () => ({
  toast: { error: (...args: unknown[]) => mockToastError(...args) },
}));

vi.mock("@/components/fab", () => ({
  Fab: ({ label, hidden, onClick }: { label: string; hidden: boolean; onClick: () => void }) =>
    hidden ? null : (
      <button type="button" aria-label={label} onClick={onClick}>
        +
      </button>
    ),
}));

function renderFab(overrides: Partial<ComponentProps<typeof TripFab>> = {}) {
  const handlers = {
    onAddSchedule: vi.fn(),
    onAddPollOption: vi.fn(),
    onAddCandidate: vi.fn(),
    onAddExpense: vi.fn(),
    onAddSouvenir: vi.fn(),
  };
  renderWithIntl(
    <TripFab
      mobileTab="schedule"
      isPollSelected={false}
      canEdit={true}
      online={true}
      canAddPollOption={false}
      scheduleLimitReached={false}
      scheduleLimitMessage="limit reached"
      {...handlers}
      {...overrides}
    />,
  );
  return handlers;
}

describe("TripFab", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("adds a schedule on the schedule tab", () => {
    const handlers = renderFab();
    fireEvent.click(screen.getByRole("button", { name: "予定を追加" }));
    expect(handlers.onAddSchedule).toHaveBeenCalledTimes(1);
  });

  it("shows the limit message instead of opening the dialog when the schedule limit is reached", () => {
    const handlers = renderFab({ scheduleLimitReached: true });
    fireEvent.click(screen.getByRole("button", { name: "予定を追加" }));
    expect(handlers.onAddSchedule).not.toHaveBeenCalled();
    expect(mockToastError).toHaveBeenCalledWith("limit reached");
  });

  it("adds a poll option while the poll is selected", () => {
    const handlers = renderFab({ isPollSelected: true, canAddPollOption: true });
    fireEvent.click(screen.getByRole("button", { name: "日程案追加" }));
    expect(handlers.onAddPollOption).toHaveBeenCalledTimes(1);
    expect(handlers.onAddSchedule).not.toHaveBeenCalled();
  });

  it("is hidden on the poll when the user cannot add options", () => {
    renderFab({ isPollSelected: true, canAddPollOption: false });
    expect(screen.queryByRole("button")).toBeNull();
  });

  it.each([
    ["candidates", "候補を追加", "onAddCandidate"],
    ["expenses", "費用を追加", "onAddExpense"],
    ["souvenirs", "お土産を追加", "onAddSouvenir"],
  ] as const)("targets the %s tab", (mobileTab, label, handler) => {
    const handlers = renderFab({ mobileTab });
    fireEvent.click(screen.getByRole("button", { name: label }));
    expect(handlers[handler]).toHaveBeenCalledTimes(1);
  });

  // The map tab has nothing to add, yet the button has always been shown there
  // with the souvenir label. Pinned so that hiding it is a deliberate change.
  it("still shows an inert button on the map tab", () => {
    const handlers = renderFab({ mobileTab: "map" });
    fireEvent.click(screen.getByRole("button", { name: "お土産を追加" }));
    for (const handler of Object.values(handlers)) {
      expect(handler).not.toHaveBeenCalled();
    }
  });

  it.each([
    ["viewer", { canEdit: false }],
    ["offline", { online: false }],
    ["bookmarks tab", { mobileTab: "bookmarks" }],
    ["activity tab", { mobileTab: "activity" }],
  ] as const)("is hidden for %s", (_name, overrides) => {
    renderFab(overrides);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
