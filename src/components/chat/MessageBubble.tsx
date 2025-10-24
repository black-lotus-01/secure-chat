import { Check, CheckCheck, Clock, Download, FileText, AlertCircle, Reply } from "lucide-react";
import { Avatar } from "@/components/chat/Avatar";
import { Button } from "@/components/ui/button";
import { MessageStatusTooltip } from "./MessageStatusTooltip";
import { MessageRetryButton } from "./MessageRetryButton";
import { MessageReplyPreview } from "./MessageReplyPreview";
import { MessageReactions } from "./MessageReactions";
import { EmojiPicker } from "./EmojiPicker";
import { cn } from "@/lib/utils";

interface ReplyMessage {
  id: string;
  content: string;
  sender: 'me' | 'other';
  senderName?: string;
}

interface Reaction {
  emoji: string;
  count: number;
  hasReacted: boolean;
}

interface Message {
  id: string;
  content: string;
  type: 'text' | 'image' | 'file' | 'audio';
  sender: 'me' | 'other';
  timestamp: string;
  status?: 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
  fileName?: string;
  fileSize?: string;
  replyTo?: ReplyMessage;
  reactions?: Reaction[];
}

interface MessageBubbleProps {
  message: Message;
  showAvatar?: boolean;
  isLastInGroup?: boolean;
  contactName?: string;
  onRetryMessage?: (messageId: string) => void;
  onReplyToMessage?: (message: Message) => void;
  onToggleReaction?: (messageId: string, emoji: string) => void;
}

export function MessageBubble({ 
  message, 
  showAvatar = true, 
  isLastInGroup = true,
  contactName,
  onRetryMessage,
  onReplyToMessage,
  onToggleReaction 
}: MessageBubbleProps) {
  const isOwn = message.sender === 'me';

  const StatusIcon = () => {
    if (!isOwn) return null;
    
    switch (message.status) {
      case 'sending':
        return (
          <div className="flex items-center gap-1">
            <Clock className="h-3 w-3 text-muted-foreground animate-spin" />
            <span className="text-xs text-muted-foreground">Sending</span>
          </div>
        );
      case 'sent':
        return (
          <div className="flex items-center gap-1" title="Message sent">
            <Check className="h-3 w-3 text-muted-foreground" />
          </div>
        );
      case 'delivered':
        return (
          <div className="flex items-center gap-1" title="Message delivered">
            <CheckCheck className="h-3 w-3 text-muted-foreground" />
          </div>
        );
      case 'read':
        return (
          <div className="flex items-center gap-1" title="Message read">
            <CheckCheck className="h-3 w-3 text-primary" />
          </div>
        );
      case 'failed':
        return (
          <div className="flex items-center gap-1" title="Failed to send">
            <Clock className="h-3 w-3 text-destructive" />
            <span className="text-xs text-destructive">Failed</span>
          </div>
        );
      default:
        return null;
    }
  };

  const renderFileContent = () => {
    if (message.type !== 'file') return null;

    return (
      <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/30 border border-border/50">
        <div className="flex-shrink-0">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
            <FileText className="h-5 w-5 text-primary" />
          </div>
        </div>
        
        <div className="flex-1 min-w-0">
          <p className="font-medium text-sm truncate">
            {message.fileName || 'Unknown file'}
          </p>
          <p className="text-xs text-muted-foreground">
            {message.fileSize || 'Unknown size'}
          </p>
        </div>
        
        <Button size="sm" variant="ghost" className="h-8 w-8 p-0 flex-shrink-0">
          <Download className="h-4 w-4" />
        </Button>
      </div>
    );
  };

  return (
    <div className={cn(
      "flex gap-2 animate-message-in",
      isOwn ? "justify-end" : "justify-start",
      showAvatar ? "mt-2" : "mt-0.5"
    )}>
      {/* Avatar for incoming messages */}
      {!isOwn && (
        <div className="flex-shrink-0">
          {showAvatar ? (
            <Avatar
              name={contactName || "Contact"}
              size="sm"
              showStatus={false}
            />
          ) : (
            <div className="w-8" />
          )}
        </div>
      )}

      {/* Message bubble */}
      <div 
        className={cn(
          "group max-w-xs lg:max-w-md px-4 py-2 rounded-bubble relative",
          "break-words cursor-pointer",
          isOwn 
            ? "bg-chat-bubble-own text-chat-bubble-own-foreground" 
            : "bg-chat-bubble-other text-chat-bubble-other-foreground border border-border/50",
          !isOwn && showAvatar && "rounded-tl-md",
          !isOwn && isLastInGroup && "rounded-bl-md", 
          isOwn && showAvatar && "rounded-tr-md",
          isOwn && isLastInGroup && "rounded-br-md"
        )}
      >
        {/* Reply preview */}
        {message.replyTo && (
          <MessageReplyPreview 
            replyToMessage={message.replyTo}
            className="mb-2"
          />
        )}

        {/* Action buttons - show on hover */}
        <div className={cn(
          "absolute -top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100",
          "transition-opacity duration-200"
        )}>
          {onToggleReaction && (
            <EmojiPicker 
              onEmojiSelect={(emoji) => onToggleReaction(message.id, emoji)}
            />
          )}
          {onReplyToMessage && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onReplyToMessage(message)}
              className={cn(
                "h-6 w-6 p-0 bg-background border border-border shadow-sm",
                "hover:bg-muted"
              )}
            >
              <Reply className="h-3 w-3" />
            </Button>
          )}
        </div>

        {message.type === 'file' ? renderFileContent() : (
          <p className="text-sm leading-relaxed">{message.content}</p>
        )}

        {/* Message reactions */}
        {message.reactions && onToggleReaction && (
          <MessageReactions 
            reactions={message.reactions}
            onToggleReaction={(emoji) => onToggleReaction(message.id, emoji)}
            className="mt-2"
          />
        )}
        
        {/* Timestamp and status - only show on last message in group */}
        {isLastInGroup && (
          <div className={cn(
            "flex items-center gap-2 mt-1",
            isOwn ? "justify-end" : "justify-start"
          )}>
            <span className="text-xs opacity-70">
              {message.timestamp}
            </span>
            {isOwn && (
              <div className="flex items-center gap-1">
                <MessageStatusTooltip 
                  status={message.status || 'sent'}
                  timestamp={message.timestamp}
                  isEncrypted={true}
                  recipientName={contactName}
                />
                {message.status === 'failed' && onRetryMessage && (
                  <MessageRetryButton 
                    onRetry={() => onRetryMessage(message.id)}
                    className="ml-1"
                  />
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}