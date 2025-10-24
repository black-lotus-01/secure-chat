import { Reply, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface ReplyMessage {
  id: string;
  content: string;
  sender: 'me' | 'other';
  senderName?: string;
}

interface MessageReplyIndicatorProps {
  replyToMessage: ReplyMessage;
  onCancelReply: () => void;
  className?: string;
}

export function MessageReplyIndicator({ 
  replyToMessage, 
  onCancelReply,
  className 
}: MessageReplyIndicatorProps) {
  const isOwnMessage = replyToMessage.sender === 'me';
  
  return (
    <div className={cn(
      "flex items-center gap-2 p-3 bg-muted/50 border-l-4 border-l-primary",
      "animate-slide-down",
      className
    )}>
      <Reply className="h-4 w-4 text-primary flex-shrink-0" />
      
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-xs font-medium text-primary">
            Replying to {isOwnMessage ? 'yourself' : replyToMessage.senderName || 'Contact'}
          </span>
        </div>
        
        <p className="text-sm text-muted-foreground truncate">
          {replyToMessage.content}
        </p>
      </div>
      
      <Button
        size="sm"
        variant="ghost"
        onClick={onCancelReply}
        className="h-6 w-6 p-0 flex-shrink-0"
      >
        <X className="h-3 w-3" />
      </Button>
    </div>
  );
}