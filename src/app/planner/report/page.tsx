import { Suspense } from "react";
import { PlannerReportView } from "@/components/planner/planner-report-view";
import { SkeletonCard } from "@/components/ui";

export default function PlannerReportPage() {
  return (
    <Suspense fallback={<SkeletonCard className="mx-auto max-w-4xl min-h-[320px]" />}>
      <PlannerReportView />
    </Suspense>
  );
}
