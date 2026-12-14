import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/lib/query-keys";
import messages from "@/messages/ja.json";
import { useSaveToBookmark } from "./use-save-to-bookmark";

const mockApi = vi.fn();
vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  api: (...args: unknown[]) => mockApi(...args),
}));

const mockToastSuccess = vi.fn();
const mockToastError = vi.fn();
vi.mock("sonner", () => ({
  toast: {
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
  },
}));

function renderSaveToBookmark() {
  const queryClient = new QueryClient();
  const invalidate = vi.spyOn(queryClient, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <NextIntlClientProvider locale="ja" messages={messages}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </NextIntlClientProvider>
  );
  return { invalidate, ...renderHook(() => useSaveToBookmark("trip-1"), { wrapper }) };
}

describe("useSaveToBookmark", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("opens the list picker when schedules are chosen", () => {
    const { result } = renderSaveToBookmark();
    expect(result.current.pickerOpen).toBe(false);
    act(() => result.current.saveToBookmark(["s1", "s2"]));
    expect(result.current.pickerOpen).toBe(true);
    expect(mockApi).not.toHaveBeenCalled();
  });

  it("copies the chosen schedules to the picked list and reports the count", async () => {
    mockApi.mockResolvedValue(undefined);
    const { result, invalidate } = renderSaveToBookmark();
    act(() => result.current.saveToBookmark(["s1", "s2"]));
    await act(() => result.current.onListSelected("list-1"));

    expect(mockApi).toHaveBeenCalledWith("/api/bookmark-lists/list-1/bookmarks/from-schedules", {
      method: "POST",
      body: JSON.stringify({ tripId: "trip-1", scheduleIds: ["s1", "s2"] }),
    });
    expect(mockToastSuccess).toHaveBeenCalledWith("2件をブックマークに保存しました");
    expect(invalidate).toHaveBeenCalledWith({ queryKey: queryKeys.bookmarks.all });
    expect(mockToastError).not.toHaveBeenCalled();
  });

  it("reports a failure without refreshing the bookmarks", async () => {
    mockApi.mockRejectedValue(new Error("network"));
    const { result, invalidate } = renderSaveToBookmark();
    act(() => result.current.saveToBookmark(["s1"]));
    await act(() => result.current.onListSelected("list-1"));

    expect(mockToastError).toHaveBeenCalledWith("ブックマークへの保存に失敗しました");
    expect(mockToastSuccess).not.toHaveBeenCalled();
    expect(invalidate).not.toHaveBeenCalled();
  });
});
