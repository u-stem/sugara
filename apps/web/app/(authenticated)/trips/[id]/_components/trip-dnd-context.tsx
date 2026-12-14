"use client";

import { type Announcements, DndContext } from "@dnd-kit/core";
import { useTranslations } from "next-intl";
import { useMemo } from "react";
import type { useTripDragAndDrop } from "@/lib/hooks/use-trip-drag-and-drop";
import { TripDragOverlay } from "./trip-drag-overlay";

function useDndAnnouncements(): Announcements {
  const tsch = useTranslations("schedule");
  return useMemo(
    () => ({
      onDragStart({ active }) {
        return tsch("dndPickUp", { id: String(active.id) });
      },
      onDragOver({ active, over }) {
        if (over) return tsch("dndMoveOver", { id: String(active.id), over: String(over.id) });
        return tsch("dndDropped", { id: String(active.id) });
      },
      onDragEnd({ active, over }) {
        if (over) return tsch("dndMovedTo", { id: String(active.id), over: String(over.id) });
        return tsch("dndDropped", { id: String(active.id) });
      },
      onDragCancel({ active }) {
        return tsch("dndCancelled", { id: String(active.id) });
      },
    }),
    [tsch],
  );
}

/** DnD scope shared by the timeline and the candidate panel, with the drag overlay. */
export function TripDndContext({
  dnd,
  children,
}: {
  dnd: ReturnType<typeof useTripDragAndDrop>;
  children: React.ReactNode;
}) {
  const announcements = useDndAnnouncements();
  return (
    <DndContext
      sensors={dnd.sensors}
      collisionDetection={dnd.collisionDetection}
      onDragStart={dnd.handleDragStart}
      onDragOver={dnd.handleDragOver}
      onDragMove={dnd.handleDragMove}
      onDragEnd={dnd.handleDragEnd}
      onDragCancel={dnd.handleDragCancel}
      accessibility={{ announcements }}
    >
      {children}
      <TripDragOverlay activeDragItem={dnd.activeDragItem} />
    </DndContext>
  );
}
