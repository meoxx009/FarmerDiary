import { AIDisclaimer } from "@/components/ui/ai-disclaimer";
import { cn } from "@/lib/utils";

export function AIFooterSlot({ className }: { className?: string }) {
  return (
    <footer aria-label="AI disclaimer" className={cn("mt-6", className)}>
      <AIDisclaimer />
    </footer>
  );
}
