import { SkeletonCard } from "@/components/ui/states";

export default function PricesLoading() {
  return (
    <div className="flex flex-col gap-6">
      <SkeletonCard className="min-h-[210px]" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SkeletonCard className="min-h-[260px] lg:col-span-5" />
        <SkeletonCard className="min-h-[260px] lg:col-span-7" />
      </div>
      <SkeletonCard className="min-h-[320px]" />
    </div>
  );
}
