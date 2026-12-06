"use client";

import dynamic from "next/dynamic";
import { SkeletonCard } from "@/components/ui/states";

const DiseaseWorkspace = dynamic(
  () =>
    import("@/components/disease/disease-workspace").then(
      (m) => m.DiseaseWorkspace
    ),
  {
    ssr: false,
    loading: () => <SkeletonCard className="min-h-[480px]" />,
  }
);

export function DiseaseClientLoader() {
  return <DiseaseWorkspace />;
}
