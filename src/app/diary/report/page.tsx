import { Suspense } from "react";
import { DiaryReportView } from "@/components/diary/diary-report-view";
import { SkeletonCard } from "@/components/ui";

export default function DiaryReportPage() {
  return (
    <Suspense fallback={<SkeletonCard className="mx-auto max-w-4xl min-h-[320px]" />}>
      <DiaryReportView />
    </Suspense>
  );
}
