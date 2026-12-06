import { SkeletonCard } from "@/components/ui/states";

export default function ChatLoading() {
  return (
    <div className="flex flex-col gap-4">
      <SkeletonCard className="min-h-[540px]" />
    </div>
  );
}
