import { Skeleton } from "@/components/ui/skeleton";

export function TripDetailSkeleton() {
  return (
    <div className="mt-4">
      {/* Mobile skeleton */}
      <div className="lg:hidden">
        <div className="flex h-11 items-center gap-2">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="ml-auto h-8 w-8 rounded-md" />
        </div>
        <div className="flex shrink-0">
          {(["w-12", "w-16", "w-12"] as const).map((w, i) => (
            <div key={w + String(i)} className="flex flex-1 items-center justify-center py-2.5">
              <Skeleton className={`h-4 ${w}`} />
            </div>
          ))}
        </div>
        <div className="rounded-lg border bg-card">
          <div className="flex gap-1.5 px-3 pt-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[44px] w-14 rounded-full" />
            ))}
          </div>
          <div className="p-4">
            <Skeleton className="mb-3 h-9 w-full rounded-md" />
            <div className="mb-2 flex items-center gap-1.5">
              <Skeleton className="h-8 flex-1 rounded-md" />
              <Skeleton className="h-8 flex-1 rounded-md" />
              <Skeleton className="h-8 flex-1 rounded-md" />
            </div>
            <div className="mb-2 flex items-center gap-1.5">
              <Skeleton className="h-7 w-24 rounded-full" />
              <Skeleton className="h-7 w-7 rounded-md" />
              <Skeleton className="h-7 w-7 rounded-md" />
            </div>
            <div className="space-y-1.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="flex gap-3 py-1.5">
                  <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
                  <Skeleton className="h-20 flex-1 rounded-md" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Desktop skeleton */}
      <div className="hidden lg:block">
        <div className="mb-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="mt-2 h-4 w-64" />
          <div className="mt-3 flex items-center gap-2">
            <Skeleton className="h-8 w-20 rounded-md" />
            <Skeleton className="h-8 w-20 rounded-md" />
          </div>
        </div>
        <div className="flex gap-4">
          <div className="flex min-w-0 max-h-[calc(100vh-12rem)] flex-[3] flex-col rounded-lg border bg-card">
            <div className="flex shrink-0 gap-1.5 px-3 pt-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-7 w-14 rounded-full" />
              ))}
            </div>
            <div className="p-4">
              <Skeleton className="mb-3 h-9 w-full rounded-md" />
              <div className="mb-2 flex items-center gap-1.5">
                <Skeleton className="h-4 w-20" />
                <div className="ml-auto flex items-center gap-1.5">
                  <Skeleton className="h-8 w-24 rounded-md" />
                  <Skeleton className="h-8 w-16 rounded-md" />
                  <Skeleton className="h-8 w-16 rounded-md" />
                </div>
              </div>
              <div className="mb-2 flex items-center gap-1.5">
                <Skeleton className="h-7 w-24 rounded-full" />
                <Skeleton className="h-7 w-7 rounded-md" />
                <Skeleton className="h-7 w-7 rounded-md" />
              </div>
              <div className="space-y-1.5">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex gap-3 py-1.5">
                    <Skeleton className="h-7 w-7 shrink-0 rounded-full" />
                    <Skeleton className="h-24 flex-1 rounded-md" />
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="flex-[2] self-start sticky top-4 rounded-lg border border-dashed bg-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <Skeleton className="h-5 w-20" />
              <Skeleton className="h-8 w-20 rounded-md" />
            </div>
            <div className="space-y-2">
              {[1, 2].map((i) => (
                <div key={i} className="flex items-center gap-2 py-1">
                  <Skeleton className="h-2.5 w-2.5 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-1">
                    <Skeleton className="h-4 w-24" />
                    <Skeleton className="h-3 w-16" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
