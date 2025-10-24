import { useState, useRef, KeyboardEvent, useEffect } from "react";
import { Send, Paperclip, Mic, Smile, Image, File } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useTypingIndicator } from "@/hooks/use-typing-indicator";
import { MessageReplyIndicator } from "./MessageReplyIndicator";
import { cn } from "@/lib/utils";

interface ReplyMessage {
  id: string;
  content: string;
  sender: 'me' | 'other';
  senderName?: string;
}

interface MessageComposerProps {
  onSendMessage: (content: string, type?: 'text' | 'file' | 'image', replyToId?: string) => void;
  conversationId?: string;
  replyToMessage?: ReplyMessage;
  onCancelReply?: () => void;
}

export function MessageComposer({ 
  onSendMessage, 
  conversationId, 
  replyToMessage, 
  onCancelReply 
}: MessageComposerProps) {
  const [message, setMessage] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { startTyping, stopTyping } = useTypingIndicator({ 
    conversationId: conversationId || '',
    enabled: !!conversationId 
  });

  const handleSend = async () => {
    if (message.trim()) {
      await stopTyping();
      onSendMessage(message.trim(), 'text', replyToMessage?.id);
      setMessage("");
      onCancelReply?.();
      if (textareaRef.current) {
        textareaRef.current.style.height = 'auto';
      }
    }
  };

  const handleKeyDown = async (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      await handleSend();
    }
  };

  const handleInputChange = async (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setMessage(e.target.value);
    adjustTextareaHeight();
    
    if (e.target.value.trim()) {
      await startTyping();
    } else {
      await stopTyping();
    }
  };

  useEffect(() => {
    return () => {
      stopTyping();
    };
  }, [conversationId, stopTyping]);

  const handleFileUpload = (type: 'file' | 'image') => {
    fileInputRef.current?.click();
  };

  const adjustTextareaHeight = () => {
    const textarea = textareaRef.current;
    if (textarea) {
      textarea.style.height = 'auto';
      textarea.style.height = Math.min(textarea.scrollHeight, 120) + 'px';
    }
  };

  const emojis = ['👍', '❤️', '😂', '😮', '😢', '😡', '🔥', '👏'];

  return (
    <div>
      {/* Reply indicator */}
      {replyToMessage && onCancelReply && (
        <MessageReplyIndicator
          replyToMessage={replyToMessage}
          onCancelReply={onCancelReply}
        />
      )}
      
      <div className="p-4">
      <div className="flex items-end gap-3">
        {/* Attachment Menu */}
        <Popover>
          <PopoverTrigger asChild>
            <Button size="sm" variant="ghost" className="h-10 w-10 p-0 flex-shrink-0">
              <Paperclip className="h-5 w-5" />
            </Button>
          </PopoverTrigger>
          <PopoverContent side="top" className="w-auto p-2">
            <div className="flex gap-2">
              <Button 
                size="sm" 
                variant="ghost" 
                onClick={() => handleFileUpload('image')}
                className="flex flex-col gap-1 h-auto p-3"
              >
                <Image className="h-5 w-5" />
                <span className="text-xs">Photo</span>
              </Button>
              <Button 
                size="sm" 
                variant="ghost"
                onClick={() => handleFileUpload('file')}
                className="flex flex-col gap-1 h-auto p-3"
              >
                <File className="h-5 w-5" />
                <span className="text-xs">File</span>
              </Button>
            </div>
          </PopoverContent>
        </Popover>

        {/* Message Input */}
        <div className="flex-1 relative">
          <Textarea
            ref={textareaRef}
            placeholder="Type a message..."
            value={message}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            className="resize-none pr-12 min-h-[42px] max-h-[120px] bg-input border-border"
            rows={1}
          />

          {/* Emoji Picker */}
          <Popover>
            <PopoverTrigger asChild>
              <Button 
                size="sm" 
                variant="ghost" 
                className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 p-0"
              >
                <Smile className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent side="top" className="w-auto p-2">
              <div className="grid grid-cols-4 gap-1">
                {emojis.map((emoji) => (
                  <Button
                    key={emoji}
                    size="sm"
                    variant="ghost"
                    className="h-8 w-8 p-0"
                    onClick={() => setMessage(prev => prev + emoji)}
                  >
                    {emoji}
                  </Button>
                ))}
              </div>
            </PopoverContent>
          </Popover>
        </div>

        {/* Voice/Send Button */}
        {message.trim() ? (
          <Button 
            onClick={handleSend}
            size="sm" 
            className="h-10 w-10 p-0 flex-shrink-0"
          >
            <Send className="h-4 w-4" />
          </Button>
        ) : (
          <Button 
            size="sm" 
            variant="ghost"
            className={cn(
              "h-10 w-10 p-0 flex-shrink-0",
              isRecording && "text-destructive"
            )}
            onMouseDown={() => setIsRecording(true)}
            onMouseUp={() => setIsRecording(false)}
            onMouseLeave={() => setIsRecording(false)}
          >
            <Mic className={cn("h-5 w-5", isRecording && "animate-pulse-subtle")} />
          </Button>
        )}
      </div>

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onSendMessage(file.name, file.type.startsWith('image/') ? 'image' : 'file');
          }
        }}
      />

        {/* Recording indicator */}
        {isRecording && (
          <div className="flex items-center gap-2 mt-2 text-sm text-muted-foreground">
            <div className="w-2 h-2 bg-destructive rounded-full animate-pulse-subtle" />
            Recording... Release to send
          </div>
        )}
      </div>
    </div>
  );
}