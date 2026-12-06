import { SkeletonCard } from "@/components/ui/states";

export default function ProfitLoading() {
  return (
    <div className="flex flex-col gap-6">
      <SkeletonCard className="min-h-[220px]" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <SkeletonCard className="min-h-[420px]" />
        <SkeletonCard className="min-h-[420px]" />
      </div>
      <SkeletonCard className="min-h-[180px]" />
    </div>
  );
}
