import { useState, useRef, useEffect } from "react";
import { Phone, Video, MoreVertical, Shield, Info, Wifi, WifiOff, Clock, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/chat/Avatar";
import { MessageBubble } from "@/components/chat/MessageBubble";
import { MessageComposer } from "@/components/chat/MessageComposer";
import { ConnectionStatusBanner } from "@/components/chat/ConnectionStatusBanner";
import { useOfflineMessaging } from "@/hooks/use-offline-messaging";
import { cn } from "@/lib/utils";

interface Contact {
  id: string;
  name: string;
  status: 'online' | 'away' | 'offline';
  verified?: boolean;
}

interface ReplyMessage {
  id: string;
  content: string;
  sender: 'me' | 'other';
  senderName?: string;
}

interface Message {
  id: string;
  content: string;
  // Include 'reaction' here even though reaction messages are filtered
  // out of the UI. Defining it in the union allows type safety when
  // mapping offline message types.
  type: 'text' | 'image' | 'file' | 'audio' | 'reaction';
  sender: 'me' | 'other';
  timestamp: string;
  status?: 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
  fileName?: string;
  fileSize?: string;
  replyTo?: ReplyMessage;
  reactions?: Array<{
    emoji: string;
    count: number;
    hasReacted: boolean;
  }>;
}

interface ChatAreaProps {
  contact: Contact;
}

export function ChatArea({ contact }: ChatAreaProps) {
  const [replyToMessage, setReplyToMessage] = useState<ReplyMessage | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Local reactions state. The offline messaging system currently doesn't
  // support reaction synchronisation, so we maintain a per‑message map of
  // reactions in this component. When a user toggles a reaction the map
  // updates and the UI re-renders accordingly. This state does not
  // persist across sessions or synchronise with other devices, but
  // provides basic feedback locally.
  const [reactionsMap, setReactionsMap] = useState<Record<string, Message['reactions']>>({});
  
  // Use offline messaging hook
  const {
    messages: offlineMessages,
    connectionStatus,
    isLoading,
    sendMessage: sendOfflineMessage,
    markAsRead,
    syncMessages,
    hasQueuedMessages
  } = useOfflineMessaging({
    conversationId: `conversation-${contact.id}`,
    contactId: contact.id,
    autoSync: true
  });

  // Convert offline messages to UI message format
  const messages: Message[] = offlineMessages
    // Ignore reaction messages themselves; these will be used to update
    // local reaction state via the effect defined below.
    .filter(msg => msg.type !== 'reaction')
    .map(msg => {
    const baseMsg: Message = {
      id: msg.id,
      content: msg.content,
      type: msg.type as any,
      sender: msg.senderId === contact.id ? 'other' : 'me',
      timestamp: new Date(msg.timestamp).toLocaleTimeString([], { 
        hour: '2-digit', 
        minute: '2-digit' 
      }),
      status: msg.status as any,
      fileName: msg.metadata?.fileName,
      fileSize: msg.metadata?.fileSize,
      replyTo: msg.replyTo ? {
        id: msg.replyTo,
        content: msg.metadata?.replyContent || '',
        sender: msg.metadata?.replySender || 'other'
      } : undefined,
      reactions: msg.reactions ? Object.entries(msg.reactions).map(([userId, emoji]) => ({
        emoji,
        count: 1,
        hasReacted: userId === 'me'
      })) : undefined
    };
    // Override reactions from the local reactions map if present. This allows
    // the UI to reflect toggled reactions even though the offline messaging
    // store does not persist them.
    const overrideReactions = reactionsMap[baseMsg.id];
    return overrideReactions ? { ...baseMsg, reactions: overrideReactions } : baseMsg;
  });

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Process incoming reaction messages. Offline messages with type 'reaction'
  // carry metadata specifying the target message ID and whether the reaction
  // was added or removed. When such messages arrive, update the local
  // reactionsMap so that the UI reflects the other party's reactions.
  useEffect(() => {
    offlineMessages.forEach((msg) => {
      if (msg.type === 'reaction' && msg.metadata?.messageId && msg.content) {
        const targetId = msg.metadata.messageId as string;
        const action = msg.metadata.action as 'add' | 'remove' | undefined;
        const emoji = msg.content as string;
        if (!action) return;
        setReactionsMap((prev) => {
          const current = prev[targetId] ?? [];
          const reactions: any[] = current.map((r: any) => ({ ...r }));
          const idx = reactions.findIndex((r: any) => r.emoji === emoji);
          if (action === 'add') {
            if (idx !== -1) {
              // If already exists, increment count and set hasReacted to false (other user reacted)
              reactions[idx] = { ...reactions[idx], count: reactions[idx].count + 1, hasReacted: reactions[idx].hasReacted };
            } else {
              reactions.push({ emoji, count: 1, hasReacted: false });
            }
          } else if (action === 'remove') {
            if (idx !== -1) {
              const newCount = reactions[idx].count - 1;
              if (newCount <= 0) {
                reactions.splice(idx, 1);
              } else {
                reactions[idx] = { ...reactions[idx], count: newCount };
              }
            }
          }
          return { ...prev, [targetId]: reactions };
        });
      }
    });
  }, [offlineMessages]);

  useEffect(() => {
    // Mark messages as read when conversation is viewed
    if (messages.length > 0) {
      markAsRead();
    }
  }, [messages.length, markAsRead]);

  const handleSendMessage = async (content: string, type: 'text' | 'file' | 'image' = 'text', replyToId?: string) => {
    try {
      const metadata: any = {};
      
      if (replyToId && replyToMessage) {
        metadata.replyContent = replyToMessage.content;
        metadata.replySender = replyToMessage.sender;
      }
      
      if (type === 'file' || type === 'image') {
        metadata.fileName = content;
        metadata.fileSize = '2.3 KB'; // Would be calculated from actual file
      }

      await sendOfflineMessage(content, type, metadata, replyToId);
      
      // Clear reply state after sending
      if (replyToId) {
        setReplyToMessage(null);
      }
    } catch (error) {
      console.error('Failed to send message:', error);
    }
  };

  const handleReplyToMessage = (message: Message) => {
    setReplyToMessage({
      id: message.id,
      content: message.content,
      sender: message.sender,
      senderName: message.sender === 'other' ? contact.name : undefined
    });
  };

  const handleCancelReply = () => {
    setReplyToMessage(null);
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    // Determine whether this toggle will add or remove the user's reaction so
    // that we can send the appropriate reaction message to the contact.
    const currentReactions = reactionsMap[messageId] ?? messages.find(m => m.id === messageId)?.reactions ?? [];
    const existing = currentReactions.find((r: any) => r.emoji === emoji);
    const isRemoving = existing?.hasReacted;
    const action = isRemoving ? 'remove' : 'add';

    // Update local reactions map optimistically
    setReactionsMap(prev => {
      const cur = prev[messageId] ?? currentReactions;
      const newReactions: any[] = cur.map((r: any) => ({ ...r }));
      const idx = newReactions.findIndex((r: any) => r.emoji === emoji);
      if (idx !== -1) {
        // Reaction exists – toggle hasReacted and adjust count
        const existingReaction = newReactions[idx];
        const newHasReacted = !existingReaction.hasReacted;
        const newCount = existingReaction.count + (newHasReacted ? 1 : -1);
        if (newCount <= 0) {
          newReactions.splice(idx, 1);
        } else {
          newReactions[idx] = { ...existingReaction, hasReacted: newHasReacted, count: newCount };
        }
      } else {
        // No existing reaction with this emoji; add it
        newReactions.push({ emoji, count: 1, hasReacted: true });
      }
      return { ...prev, [messageId]: newReactions };
    });

    // Send a reaction message through the offline messaging system so that
    // the other party can update their UI. The `content` field carries the
    // emoji and metadata identifies the target message and whether the
    // reaction was added or removed.
    try {
      await sendOfflineMessage(emoji, 'reaction' as any, { messageId, action });
    } catch (err) {
      console.error('Failed to send reaction message:', err);
    }
  };

  const handleRetryMessage = async (messageId: string) => {
    const failedMessage = offlineMessages.find(msg => msg.id === messageId);
    if (!failedMessage) return;
    
    try {
      // Resend the message with same content
      await sendOfflineMessage(
        failedMessage.content,
        failedMessage.type as any,
        failedMessage.metadata,
        failedMessage.replyTo
      );
    } catch (error) {
      console.error('Failed to retry message:', error);
    }
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-border bg-background/50 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <Avatar
            name={contact.name}
            status={contact.status}
            size="md"
          />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-semibold text-foreground">{contact.name}</h2>
              {contact.verified && (
                <Shield className="h-4 w-4 text-primary" />
              )}
              
              {/* Connection Status */}
              {connectionStatus.isOnline ? (
                <Wifi className="h-3 w-3 text-green-500" />
              ) : (
                <WifiOff className="h-3 w-3 text-destructive" />
              )}
            </div>
            
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>
                {contact.status === 'online' ? 'Active now' : 'Last seen recently'}
              </span>
              
              {/* Queued Messages Badge */}
              {hasQueuedMessages && (
                <Badge variant="secondary" className="text-xs px-1 py-0">
                  <Clock className="h-3 w-3 mr-1" />
                  {connectionStatus.queuedMessageCount} queued
                </Badge>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Sync Button */}
          <Button 
            size="sm" 
            variant="ghost" 
            className="h-9 w-9 p-0"
            onClick={syncMessages}
            disabled={isLoading}
          >
            <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} />
          </Button>
          
          <Button size="sm" variant="ghost" className="h-9 w-9 p-0">
            <Phone className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="ghost" className="h-9 w-9 p-0">
            <Video className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="ghost" className="h-9 w-9 p-0">
            <Info className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="ghost" className="h-9 w-9 p-0">
            <MoreVertical className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Connection Status Banner */}
      <ConnectionStatusBanner
        isOnline={connectionStatus.isOnline}
        isConnectedToRelay={connectionStatus.isConnectedToRelay}
        queuedMessageCount={connectionStatus.queuedMessageCount}
        lastSyncAt={connectionStatus.lastSyncAt}
        onRetryConnection={syncMessages}
      />

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-1 chat-scrollbar">
        {messages.map((message, index) => {
          const showAvatar = index === 0 || messages[index - 1].sender !== message.sender;
          const isLastInGroup = index === messages.length - 1 || messages[index + 1]?.sender !== message.sender;
          const previousMessage = index > 0 ? messages[index - 1] : null;
          
          // Check if we should show a timestamp separator
          const shouldShowTimestamp = !previousMessage || 
            (message.timestamp && previousMessage.timestamp && 
             new Date(message.timestamp).getTime() - new Date(previousMessage.timestamp).getTime() > 15 * 60 * 1000);
          
          return (
            <div key={message.id} className="space-y-1">
              {/* Timestamp separator */}
              {shouldShowTimestamp && (
                <div className="flex justify-center my-4">
                  <div className="bg-background/80 backdrop-blur-sm px-3 py-1 rounded-full border border-border/50">
                    <span className="text-xs text-muted-foreground">
                      {new Date(message.timestamp).toLocaleTimeString([], { 
                        hour: '2-digit', 
                        minute: '2-digit' 
                      })}
                    </span>
                  </div>
                </div>
              )}
              
              <MessageBubble
                message={message}
                showAvatar={showAvatar}
                isLastInGroup={isLastInGroup}
                contactName={contact.name}
                onReplyToMessage={handleReplyToMessage}
                onToggleReaction={handleToggleReaction}
                onRetryMessage={handleRetryMessage}
              />
            </div>
          );
        })}
        <div ref={messagesEndRef} />
      </div>

      {/* Composer */}
      <div className="border-t border-border bg-background/50 backdrop-blur-sm">
        <MessageComposer 
          onSendMessage={handleSendMessage}
          conversationId="demo-conversation"
          replyToMessage={replyToMessage}
          onCancelReply={handleCancelReply}
        />
      </div>
    </div>
  );
}