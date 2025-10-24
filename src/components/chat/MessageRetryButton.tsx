import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface MessageRetryButtonProps {
  onRetry: () => void;
  isRetrying?: boolean;
  className?: string;
}

export function MessageRetryButton({ 
  onRetry, 
  isRetrying = false, 
  className 
}: MessageRetryButtonProps) {
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={onRetry}
      disabled={isRetrying}
      className={cn(
        "h-6 px-2 text-xs text-destructive hover:text-destructive hover:bg-destructive/10",
        className
      )}
    >
      <RotateCcw className={cn("h-3 w-3 mr-1", isRetrying && "animate-spin")} />
      {isRetrying ? "Retrying..." : "Retry"}
    </Button>
  );
}