"use client";

import dynamic from "next/dynamic";
import { SkeletonCard } from "@/components/ui/states";

const ChatWorkspace = dynamic(
  () => import("@/components/chat/chat-workspace").then((m) => m.ChatWorkspace),
  {
    ssr: false,
    loading: () => <SkeletonCard className="min-h-[540px]" />,
  }
);

export function ChatClientLoader() {
  return <ChatWorkspace />;
}
