import { Suspense } from "react";
import { ChatClientLoader } from "@/components/chat/chat-client-loader";
import { SkeletonCard } from "@/components/ui/states";

export default function ChatPage() {
  return (
    <Suspense fallback={<SkeletonCard className="min-h-[540px]" />}>
      <ChatClientLoader />
    </Suspense>
  );
}
