"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { api, getApiErrorMessage } from "@/lib/api";
import { queryKeys } from "@/lib/query-keys";

/** Drives the "save schedules to a bookmark list" flow: pick a list, then copy. */
export function useSaveToBookmark(tripId: string) {
  const tm = useTranslations("messages");
  const queryClient = useQueryClient();
  const [scheduleIds, setScheduleIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);

  const saveToBookmark = useCallback((ids: string[]) => {
    setScheduleIds(ids);
    setPickerOpen(true);
  }, []);

  const onListSelected = useCallback(
    async (listId: string) => {
      try {
        await api(`/api/bookmark-lists/${listId}/bookmarks/from-schedules`, {
          method: "POST",
          body: JSON.stringify({ tripId, scheduleIds }),
        });
        toast.success(tm("scheduleSavedToBookmarks", { count: scheduleIds.length }));
        queryClient.invalidateQueries({ queryKey: queryKeys.bookmarks.all });
      } catch (err) {
        toast.error(getApiErrorMessage(err, tm("scheduleSaveToBookmarksFailed")));
      }
    },
    [tripId, scheduleIds, queryClient],
  );

  return { saveToBookmark, pickerOpen, setPickerOpen, onListSelected };
}
