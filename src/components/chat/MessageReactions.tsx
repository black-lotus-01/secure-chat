import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface Reaction {
  emoji: string;
  count: number;
  hasReacted: boolean;
}

interface MessageReactionsProps {
  reactions: Reaction[];
  onToggleReaction: (emoji: string) => void;
  className?: string;
}

export function MessageReactions({ 
  reactions, 
  onToggleReaction,
  className 
}: MessageReactionsProps) {
  if (!reactions || reactions.length === 0) return null;

  return (
    <div className={cn(
      "flex flex-wrap gap-1 mt-1",
      className
    )}>
      {reactions.map((reaction) => (
        <Button
          key={reaction.emoji}
          size="sm"
          variant={reaction.hasReacted ? "secondary" : "outline"}
          onClick={() => onToggleReaction(reaction.emoji)}
          className={cn(
            "h-6 px-2 text-xs rounded-full transition-all",
            "hover:scale-105 active:scale-95",
            reaction.hasReacted 
              ? "bg-primary/10 text-primary border-primary/30" 
              : "bg-muted/50 hover:bg-muted"
          )}
        >
          <span className="mr-1">{reaction.emoji}</span>
          <span className="text-xs">{reaction.count}</span>
        </Button>
      ))}
    </div>
  );
}