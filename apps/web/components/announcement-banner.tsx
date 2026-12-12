"use client";

import { useQuery } from "@tanstack/react-query";
import { QUERY_CONFIG } from "@/lib/query-config";
import { queryKeys } from "@/lib/query-keys";

async function fetchAnnouncement(): Promise<{ message: string | null }> {
  const res = await fetch("/api/announcement");
  return res.json();
}

export function AnnouncementBanner() {
  // Cached so that remounting the header on every navigation does not refetch.
  const { data } = useQuery({
    queryKey: queryKeys.announcement.all,
    queryFn: fetchAnnouncement,
    ...QUERY_CONFIG.static,
    // Non-critical: a failed fetch just leaves the banner hidden.
    retry: false,
  });

  const message = data?.message || null;
  if (!message) return null;

  return (
    <div
      role="alert"
      className="animate-in slide-in-from-top fade-in duration-300 bg-yellow-500 px-4 py-2 text-center text-sm font-medium text-yellow-950 dark:bg-yellow-600 dark:text-yellow-100"
    >
      {message}
    </div>
  );
}
