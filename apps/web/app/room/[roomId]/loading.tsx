import { Skeleton } from '@/components/ui/skeleton';

export default function RoomLoading() {
  return (
    <div className="bg-bg flex h-dvh flex-col">
      <div className="h-13 border-border/50 flex items-center justify-between border-b px-4">
        <Skeleton className="h-6 w-48" />
        <Skeleton className="h-8 w-36" />
      </div>
      <div className="flex flex-1 gap-4 p-4">
        <Skeleton className="hidden h-full w-64 md:block" />
        <Skeleton className="h-full flex-1" />
        <Skeleton className="hidden h-full w-72 md:block" />
      </div>
    </div>
  );
}
