import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MessageBubble } from '@/components/chat/MessageBubble';
import { MessageComposer } from '@/components/chat/MessageComposer';
import { TypingIndicator } from '@/components/chat/TypingIndicator';
import { messageManager, Message } from '@/lib/messaging/message-manager';
import { identityManager } from '@/lib/identity/identity-manager';
import { useVirtualScroll } from '@/hooks/use-virtual-scroll';
import { memoryManager } from '@/lib/utils/memory-manager';

interface VirtualizedMessageThreadProps {
  conversationId: string;
  contactName: string;
}

const ITEM_HEIGHT = 80; // Average message height
const CONTAINER_HEIGHT = 600; // Container height

export function VirtualizedMessageThread({ 
  conversationId, 
  contactName 
}: VirtualizedMessageThreadProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isContactTyping, setIsContactTyping] = useState(false);

  // Virtual scrolling
  const { virtualItems, totalHeight, scrollToBottom, containerRef } = useVirtualScroll({
    itemHeight: ITEM_HEIGHT,
    containerHeight: CONTAINER_HEIGHT,
    overscan: 5,
    totalItems: messages.length,
  });

  useEffect(() => {
    loadMessages();
  }, [conversationId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages.length, isContactTyping]);

  useEffect(() => {
    // Check typing status periodically
    const interval = setInterval(() => {
      messageManager.getConversations().then(convs => {
        const conv = convs.find(c => c.id === conversationId);
        if (conv) {
          const typingContacts = messageManager.getTypingContacts(conversationId);
          const contactTyping = typingContacts.includes(conv.contactId);
          setIsContactTyping(contactTyping);
        }
      });
    }, 500);

    return () => clearInterval(interval);
  }, [conversationId]);

  useEffect(() => {
    if (!isLoading) {
      messageManager.markAsRead(conversationId).catch(console.error);
    }
  }, [conversationId, isLoading]);

  const loadMessages = async () => {
    try {
      const msgs = await messageManager.getMessages(conversationId);
      // Filter display messages and limit based on memory manager
      const displayMessages = msgs
        .filter(msg => msg.type !== 'receipt')
        .filter((_, index, arr) => 
          memoryManager.shouldKeepMessage(index, arr.length)
        );
      setMessages(displayMessages);
    } catch (error) {
      console.error('Failed to load messages:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = useCallback(async (
    content: string, 
    type: 'text' | 'file' | 'image' = 'text'
  ) => {
    try {
      const message = await messageManager.sendMessage(conversationId, content, type);
      if (message.type !== 'receipt') {
        setMessages(prev => [...prev, message]);
      }
    } catch (error) {
      console.error('Failed to send message:', error);
    }
  }, [conversationId]);

  const shouldGroupWithPrevious = useCallback((
    currentMessage: Message, 
    previousMessage: Message | null
  ): boolean => {
    if (!previousMessage) return false;
    if (currentMessage.senderId !== previousMessage.senderId) return false;
    
    const timeDiff = currentMessage.timestamp - previousMessage.timestamp;
    const fiveMinutes = 5 * 60 * 1000;
    
    return timeDiff < fiveMinutes;
  }, []);

  const getCurrentUserId = () => {
    return identityManager.getCurrentIdentity()?.id || '';
  };

  const formatMessageTime = (timestamp: number): string => {
    const now = new Date();
    const messageDate = new Date(timestamp);
    
    if (messageDate.toDateString() === now.toDateString()) {
      return messageDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
    
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    if (messageDate.toDateString() === yesterday.toDateString()) {
      return `Yesterday ${messageDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    }
    
    return messageDate.toLocaleDateString([], { month: 'short', day: 'numeric' });
  };

  if (isLoading) {
    return <div className="flex-1 flex items-center justify-center">Loading messages...</div>;
  }

  return (
    <div className="flex flex-col h-full">
      {/* Virtualized Messages */}
      <div 
        ref={containerRef}
        className="flex-1 overflow-y-auto p-4 chat-scrollbar"
        style={{ height: CONTAINER_HEIGHT }}
      >
        <div style={{ height: totalHeight, position: 'relative' }}>
          {virtualItems.map(({ index, start }) => {
            const message = messages[index];
            if (!message) return null;

            const isOwn = message.senderId === getCurrentUserId();
            const previousMessage = index > 0 ? messages[index - 1] : null;
            const nextMessage = index < messages.length - 1 ? messages[index + 1] : null;
            
            const isGrouped = shouldGroupWithPrevious(message, previousMessage);
            const isLastInGroup = !nextMessage || !shouldGroupWithPrevious(nextMessage, message);
            
            return (
              <div
                key={message.id}
                style={{
                  position: 'absolute',
                  top: start,
                  left: 0,
                  right: 0,
                  minHeight: ITEM_HEIGHT,
                }}
              >
                <MessageBubble
                  message={{
                    id: message.id,
                    content: message.content,
                    type: message.type as any,
                    sender: isOwn ? 'me' : 'other',
                    timestamp: formatMessageTime(message.timestamp),
                    status: message.status,
                    reactions: []
                  }}
                  showAvatar={!isGrouped}
                  isLastInGroup={isLastInGroup}
                  contactName={contactName}
                  onToggleReaction={() => {
                    console.log('Reaction toggled');
                  }}
                />
              </div>
            );
          })}
        </div>
        
        {/* Typing Indicator */}
        {isContactTyping && (
          <TypingIndicator contactName={contactName} isVisible={isContactTyping} />
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-border bg-background/50 backdrop-blur-sm">
        <MessageComposer 
          onSendMessage={handleSendMessage}
          conversationId={conversationId}
        />
      </div>
    </div>
  );
}
