import type { TripResponse } from "@sugara/shared";
import { act, cleanup, fireEvent, renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ShortcutGroup } from "@/components/shortcut-help-dialog";
import messages from "@/messages/ja.json";
import { POLL_DAY_INDEX, useTripDetailState } from "./use-trip-detail-state";
import { useTripShortcuts } from "./use-trip-shortcuts";

const mockOpenHelp = vi.fn();
const mockRegisterShortcuts = vi.fn<(groups: ShortcutGroup[]) => void>();
vi.mock("@/lib/shortcut-help-context", () => ({
  useShortcutHelp: () => ({ open: mockOpenHelp }),
  useRegisterShortcuts: (groups: ShortcutGroup[]) => mockRegisterShortcuts(groups),
}));

function helpGroupNames() {
  return (mockRegisterShortcuts.mock.lastCall?.[0] ?? []).map((group) => group.group);
}

function helpKeys() {
  return (mockRegisterShortcuts.mock.lastCall?.[0] ?? []).flatMap((group) =>
    group.items.map((item) => item.key),
  );
}

function openDialog() {
  const dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  document.body.append(dialog);
}

function makeDay(id: string, dayNumber: number): TripResponse["days"][number] {
  return {
    id,
    dayNumber,
    date: `2025-04-0${dayNumber}`,
    patterns: [
      { id: `${id}-p1`, label: "Default", isDefault: true, sortOrder: 0, schedules: [] },
      { id: `${id}-p2`, label: "Rainy", isDefault: false, sortOrder: 1, schedules: [] },
    ],
  };
}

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
    days: [makeDay("d1", 1), makeDay("d2", 2), makeDay("d3", 3)],
    candidates: [],
    scheduleCount: 0,
    expenseCount: 0,
    memberCount: 1,
    poll: null,
    mapsEnabled: false,
    ...overrides,
  };
}

const KEY_CODES: Record<string, string> = {
  "[": "BracketLeft",
  "]": "BracketRight",
  "{": "BracketLeft",
  "}": "BracketRight",
  "?": "Slash",
};

// Keys are sent without modifiers, also the ones typed with Shift on a real
// keyboard: these tests cover what a shortcut does once it fires, not how the
// hotkey library matches the event.
function press(key: string) {
  const code = KEY_CODES[key] ?? (/\d/.test(key) ? `Digit${key}` : `Key${key.toUpperCase()}`);
  act(() => {
    fireEvent.keyDown(document, { key, code });
    fireEvent.keyUp(document, { key, code });
  });
}

type Options = Partial<Omit<Parameters<typeof useTripShortcuts>[0], "trip" | "ui">> & {
  trip?: TripResponse;
};

// Runs the shortcuts against the real page state, so a key press is checked by
// what the page would show next.
function renderShortcuts({ trip = makeTrip(), ...options }: Options = {}) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale="ja" messages={messages}>
      {children}
    </NextIntlClientProvider>
  );
  return renderHook(
    () => {
      const ui = useTripDetailState(trip);
      useTripShortcuts({
        trip,
        ui,
        isLg: true,
        canEdit: true,
        isGuest: false,
        online: true,
        ...options,
      });
      return ui;
    },
    { wrapper },
  );
}

describe("useTripShortcuts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
    document.body.replaceChildren();
  });

  describe("day navigation", () => {
    it("jumps to a day by number and ignores numbers past the last day", () => {
      const { result } = renderShortcuts();
      press("3");
      expect(result.current.selectedDay).toBe(2);
      press("4");
      expect(result.current.selectedDay).toBe(2);
    });

    it("stops [ at the first day and ] at the last day", () => {
      const { result } = renderShortcuts();
      press("[");
      expect(result.current.selectedDay).toBe(0);
      press("]");
      press("]");
      expect(result.current.selectedDay).toBe(2);
      press("]");
      expect(result.current.selectedDay).toBe(2);
      press("[");
      expect(result.current.selectedDay).toBe(1);
    });

    it("moves from the poll to the first day with either bracket", () => {
      const trip = makeTrip({ poll: { id: "poll-1" } as TripResponse["poll"] });
      const { result } = renderShortcuts({ trip });
      press("p");
      press("[");
      expect(result.current.selectedDay).toBe(0);
      press("p");
      press("]");
      expect(result.current.selectedDay).toBe(0);
    });
  });

  describe("pattern navigation", () => {
    it("stops { at the first pattern and } at the last pattern", () => {
      const { result } = renderShortcuts();
      press("{");
      expect(result.current.currentPatternIndex).toBe(0);
      press("}");
      expect(result.current.currentPatternIndex).toBe(1);
      press("}");
      expect(result.current.currentPatternIndex).toBe(1);
      press("{");
      expect(result.current.currentPatternIndex).toBe(0);
    });
  });

  describe("poll toggle", () => {
    it("switches to the poll and back to the day that was showing", () => {
      const trip = makeTrip({ poll: { id: "poll-1" } as TripResponse["poll"] });
      const { result } = renderShortcuts({ trip });
      press("2");
      press("p");
      expect(result.current.selectedDay).toBe(POLL_DAY_INDEX);
      press("p");
      expect(result.current.selectedDay).toBe(1);
    });

    it("does nothing for a trip without a poll", () => {
      const { result } = renderShortcuts();
      press("p");
      expect(result.current.selectedDay).toBe(0);
    });
  });

  describe("panel sequences", () => {
    it("switches the right panel with g then a key, without opening an add dialog", () => {
      const { result } = renderShortcuts();
      press("g");
      press("s");
      expect(result.current.rightPanelTab).toBe("souvenirs");
      expect(result.current.addSouvenirOpen).toBe(false);

      press("g");
      press("c");
      expect(result.current.rightPanelTab).toBe("candidates");
      expect(result.current.addCandidateOpen).toBe(false);
    });

    it("lets c and s add again one second after g", () => {
      const { result } = renderShortcuts();
      press("g");
      act(() => {
        vi.advanceTimersByTime(999);
      });
      press("c");
      expect(result.current.addCandidateOpen).toBe(false);

      act(() => {
        vi.advanceTimersByTime(1);
      });
      press("c");
      expect(result.current.addCandidateOpen).toBe(true);
    });

    it("keeps the panel sequences off below lg", () => {
      const { result } = renderShortcuts({ isLg: false });
      press("g");
      press("x");
      expect(result.current.rightPanelTab).toBe("candidates");
    });

    it("keeps the bookmarks panel from guests and the map panel from trips without maps", () => {
      const { result } = renderShortcuts({ isGuest: true });
      press("g");
      press("b");
      expect(result.current.rightPanelTab).toBe("candidates");
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      press("g");
      press("m");
      expect(result.current.rightPanelTab).toBe("candidates");
    });

    it("opens the map panel when the trip has maps", () => {
      const { result } = renderShortcuts({ trip: makeTrip({ mapsEnabled: true }) });
      press("g");
      press("m");
      expect(result.current.rightPanelTab).toBe("map");
    });
  });

  describe("actions", () => {
    it("opens the add and edit dialogs for an editor", () => {
      const { result } = renderShortcuts();
      press("a");
      press("c");
      press("e");
      expect(result.current.addScheduleOpen).toBe(true);
      expect(result.current.addCandidateOpen).toBe(true);
      expect(result.current.editOpen).toBe(true);
    });

    it("shows the souvenirs panel when s adds a souvenir on lg", () => {
      const { result } = renderShortcuts();
      press("s");
      expect(result.current.addSouvenirOpen).toBe(true);
      expect(result.current.rightPanelTab).toBe("souvenirs");
    });

    it("leaves the right panel alone when s adds a souvenir below lg", () => {
      const { result } = renderShortcuts({ isLg: false });
      press("s");
      expect(result.current.addSouvenirOpen).toBe(true);
      expect(result.current.rightPanelTab).toBe("candidates");
    });

    it("does nothing for a viewer", () => {
      const { result } = renderShortcuts({ canEdit: false });
      for (const key of ["a", "c", "s", "e"]) press(key);
      expect(result.current.addScheduleOpen).toBe(false);
      expect(result.current.addCandidateOpen).toBe(false);
      expect(result.current.addSouvenirOpen).toBe(false);
      expect(result.current.editOpen).toBe(false);
    });

    it("blocks adding while offline but still opens the trip editor", () => {
      const { result } = renderShortcuts({ online: false });
      for (const key of ["a", "c", "s", "e"]) press(key);
      expect(result.current.addScheduleOpen).toBe(false);
      expect(result.current.addCandidateOpen).toBe(false);
      expect(result.current.addSouvenirOpen).toBe(false);
      expect(result.current.editOpen).toBe(true);
    });
  });

  it("ignores navigation and action keys while a dialog is open", () => {
    const { result } = renderShortcuts();
    openDialog();

    for (const key of ["2", "]", "}", "a", "c", "s", "e"]) press(key);
    press("g");
    press("x");
    expect(result.current.selectedDay).toBe(0);
    expect(result.current.currentPatternIndex).toBe(0);
    expect(result.current.addScheduleOpen).toBe(false);
    expect(result.current.addCandidateOpen).toBe(false);
    expect(result.current.addSouvenirOpen).toBe(false);
    expect(result.current.editOpen).toBe(false);
    expect(result.current.rightPanelTab).toBe("candidates");
  });

  it("ignores the backward and poll keys while a dialog is open", () => {
    const trip = makeTrip({ poll: { id: "poll-1" } as TripResponse["poll"] });
    const { result } = renderShortcuts({ trip });
    // Move off the first day and pattern first, so that each key would change
    // something if it were not ignored
    press("2");
    press("}");
    openDialog();

    for (const key of ["1", "[", "{", "p"]) press(key);
    expect(result.current.selectedDay).toBe(1);
    expect(result.current.currentPatternIndex).toBe(1);
  });

  describe("shortcut help", () => {
    it("lists every entry for an editor on lg when the trip has a poll and maps", () => {
      const trip = makeTrip({ poll: { id: "poll-1" } as TripResponse["poll"], mapsEnabled: true });
      renderShortcuts({ trip });
      expect(helpGroupNames()).toEqual([
        messages.shortcuts.navigation,
        messages.shortcuts.pattern,
        messages.shortcuts.actions,
        messages.shortcuts.panel,
      ]);
      expect(helpKeys()).toEqual([
        ...["1-9", "[", "]", "p"],
        ...["{", "}"],
        ...["a", "c", "s", "e"],
        ...["g c", "g x", "g s", "g l", "g b", "g m"],
      ]);
    });

    it("leaves the actions out for a viewer", () => {
      renderShortcuts({ canEdit: false });
      expect(helpGroupNames()).toEqual([
        messages.shortcuts.navigation,
        messages.shortcuts.pattern,
        messages.shortcuts.panel,
      ]);
    });

    it("leaves the panel sequences out below lg", () => {
      renderShortcuts({ isLg: false });
      expect(helpGroupNames()).toEqual([
        messages.shortcuts.navigation,
        messages.shortcuts.pattern,
        messages.shortcuts.actions,
      ]);
    });

    it("leaves out the poll and map of a trip without them and the bookmarks of a guest", () => {
      renderShortcuts({ isGuest: true });
      expect(helpKeys()).toEqual([
        ...["1-9", "[", "]"],
        ...["{", "}"],
        ...["a", "c", "s", "e"],
        ...["g c", "g x", "g s", "g l"],
      ]);
    });
  });

  it("opens the shortcut help with ?", () => {
    renderShortcuts();
    press("?");
    expect(mockOpenHelp).toHaveBeenCalledTimes(1);
  });
});
