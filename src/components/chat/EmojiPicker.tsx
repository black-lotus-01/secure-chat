import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Smile } from "lucide-react";
import { cn } from "@/lib/utils";

const QUICK_REACTIONS = [
  "👍", "👎", "❤️", "😂", "😮", "😢", "😡", "🎉"
];

interface EmojiPickerProps {
  onEmojiSelect: (emoji: string) => void;
  className?: string;
}

export function EmojiPicker({ onEmojiSelect, className }: EmojiPickerProps) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          className={cn(
            "h-6 w-6 p-0 opacity-0 group-hover:opacity-100",
            "transition-opacity duration-200 bg-background border border-border shadow-sm",
            "hover:bg-muted",
            className
          )}
        >
          <Smile className="h-3 w-3" />
        </Button>
      </PopoverTrigger>
      <PopoverContent 
        side="top" 
        className="w-auto p-2"
        align="center"
      >
        <div className="grid grid-cols-4 gap-1">
          {QUICK_REACTIONS.map((emoji) => (
            <Button
              key={emoji}
              size="sm"
              variant="ghost"
              onClick={() => onEmojiSelect(emoji)}
              className="h-8 w-8 p-0 text-base hover:scale-110 transition-transform"
            >
              {emoji}
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}