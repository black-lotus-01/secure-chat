import { cn } from "@/lib/utils";

interface ReplyMessage {
  id: string;
  content: string;
  sender: 'me' | 'other';
  senderName?: string;
}

interface MessageReplyPreviewProps {
  replyToMessage: ReplyMessage;
  className?: string;
}

export function MessageReplyPreview({ 
  replyToMessage, 
  className 
}: MessageReplyPreviewProps) {
  const isOwnMessage = replyToMessage.sender === 'me';
  
  return (
    <div className={cn(
      "relative mb-2 p-2 rounded-md bg-muted/30 border-l-2 border-l-primary/60",
      "text-xs cursor-pointer hover:bg-muted/50 transition-colors",
      className
    )}>
      <div className="flex items-center gap-1 mb-1">
        <span className="font-medium text-primary/80">
          {isOwnMessage ? 'You' : replyToMessage.senderName || 'Contact'}
        </span>
      </div>
      
      <p className="text-muted-foreground truncate max-w-[200px]">
        {replyToMessage.content}
      </p>
    </div>
  );
}