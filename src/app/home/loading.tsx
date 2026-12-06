import { SkeletonCard } from "@/components/ui/states";

export default function HomeLoading() {
  return (
    <div className="flex flex-col gap-5">
      <SkeletonCard className="min-h-[144px]" />
      <SkeletonCard className="min-h-[72px]" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SkeletonCard className="min-h-[300px] lg:col-span-7" />
        <SkeletonCard className="min-h-[300px] lg:col-span-5" />
      </div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SkeletonCard className="min-h-[236px] lg:col-span-6" />
        <SkeletonCard className="min-h-[236px] lg:col-span-6" />
      </div>
    </div>
  );
}
