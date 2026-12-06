import { SkeletonCard } from "@/components/ui/states";

export default function WeatherLoading() {
  return (
    <div className="flex flex-col gap-5">
      <SkeletonCard className="min-h-[140px]" />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <SkeletonCard className="min-h-[240px] lg:col-span-7" />
        <SkeletonCard className="min-h-[240px] lg:col-span-5" />
      </div>
      <SkeletonCard className="min-h-[180px]" />
    </div>
  );
}
