import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnnouncementBanner } from "./announcement-banner";

function mockFetch(impl: () => Promise<unknown>) {
  const fetchMock = vi.fn(impl);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function jsonResponse(body: unknown, ok = true) {
  return Promise.resolve({ ok, json: () => Promise.resolve(body) });
}

describe("AnnouncementBanner", () => {
  let queryClient: QueryClient;

  function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }

  beforeEach(() => {
    queryClient = new QueryClient();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders the announcement message", async () => {
    mockFetch(() => jsonResponse({ message: "Maintenance tonight" }));

    render(<AnnouncementBanner />, { wrapper });

    expect((await screen.findByRole("alert")).textContent).toBe("Maintenance tonight");
  });

  it("renders nothing when there is no announcement", async () => {
    const fetchMock = mockFetch(() => jsonResponse({ message: null }));

    render(<AnnouncementBanner />, { wrapper });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("renders nothing and does not retry when the request fails", async () => {
    const fetchMock = mockFetch(() => Promise.reject(new Error("network")));

    render(<AnnouncementBanner />, { wrapper });

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(queryClient.isFetching()).toBe(0));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("does not refetch when remounted after navigation", async () => {
    const fetchMock = mockFetch(() => jsonResponse({ message: "Maintenance tonight" }));

    const first = render(<AnnouncementBanner />, { wrapper });
    await screen.findByRole("alert");
    first.unmount();

    render(<AnnouncementBanner />, { wrapper });

    expect((await screen.findByRole("alert")).textContent).toBe("Maintenance tonight");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
