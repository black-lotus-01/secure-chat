import React, { useState, useEffect, useRef } from 'react';
import { MessageBubble } from '@/components/chat/MessageBubble';
import { MessageComposer } from '@/components/chat/MessageComposer';
import { TypingIndicator } from '@/components/chat/TypingIndicator';
import { messageManager, Message } from '@/lib/messaging/message-manager';
import { identityManager } from '@/lib/identity/identity-manager';

interface MessageThreadProps {
  conversationId: string;
  contactName: string;
}

export function MessageThread({ conversationId, contactName }: MessageThreadProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isContactTyping, setIsContactTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadMessages();
  }, [conversationId]);

  useEffect(() => {
    scrollToBottom();
  }, [messages, isContactTyping]);

  useEffect(() => {
    // Check typing status periodically
    const interval = setInterval(() => {
      const conversation = messageManager.getConversations().then(convs => {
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
    // Mark messages as read when component mounts or conversation changes
    const markAsRead = async () => {
      try {
        await messageManager.markAsRead(conversationId);
      } catch (error) {
        console.error('Failed to mark messages as read:', error);
      }
    };

    if (!isLoading) {
      markAsRead();
    }
  }, [conversationId, isLoading]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const loadMessages = async () => {
    try {
      const msgs = await messageManager.getMessages(conversationId);
      // Filter out receipt messages from display
      const displayMessages = msgs.filter(msg => msg.type !== 'receipt');
      setMessages(displayMessages);
    } catch (error) {
      console.error('Failed to load messages:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSendMessage = async (content: string, type: 'text' | 'file' | 'image' = 'text') => {
    try {
      const message = await messageManager.sendMessage(conversationId, content, type);
      if (message.type !== 'receipt') {
        setMessages(prev => [...prev, message]);
      }
    } catch (error) {
      console.error('Failed to send message:', error);
    }
  };

  const shouldGroupWithPrevious = (currentMessage: Message, previousMessage: Message | null): boolean => {
    if (!previousMessage) return false;
    
    // Don't group if different senders
    if (currentMessage.senderId !== previousMessage.senderId) return false;
    
    // Don't group if more than 5 minutes apart
    const timeDiff = currentMessage.timestamp - previousMessage.timestamp;
    const fiveMinutes = 5 * 60 * 1000; // 5 minutes in milliseconds
    
    return timeDiff < fiveMinutes;
  };

  const shouldShowTimestamp = (currentMessage: Message, previousMessage: Message | null): boolean => {
    if (!previousMessage) return true;
    
    // Show timestamp if more than 15 minutes apart
    const timeDiff = currentMessage.timestamp - previousMessage.timestamp;
    const fifteenMinutes = 15 * 60 * 1000; // 15 minutes in milliseconds
    
    return timeDiff > fifteenMinutes;
  };

  const formatMessageTime = (timestamp: number): string => {
    const now = new Date();
    const messageDate = new Date(timestamp);
    
    // If today, show just time
    if (messageDate.toDateString() === now.toDateString()) {
      return messageDate.toLocaleTimeString([], { 
        hour: '2-digit', 
        minute: '2-digit' 
      });
    }
    
    // If yesterday
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    if (messageDate.toDateString() === yesterday.toDateString()) {
      return `Yesterday ${messageDate.toLocaleTimeString([], { 
        hour: '2-digit', 
        minute: '2-digit' 
      })}`;
    }
    
    // If this week, show day and time
    const daysDiff = Math.floor((now.getTime() - messageDate.getTime()) / (1000 * 60 * 60 * 24));
    if (daysDiff < 7) {
      return `${messageDate.toLocaleDateString([], { weekday: 'short' })} ${messageDate.toLocaleTimeString([], { 
        hour: '2-digit', 
        minute: '2-digit' 
      })}`;
    }
    
    // Otherwise show full date and time
    return `${messageDate.toLocaleDateString([], { 
      month: 'short', 
      day: 'numeric' 
    })} ${messageDate.toLocaleTimeString([], { 
      hour: '2-digit', 
      minute: '2-digit' 
    })}`;
  };

  const getCurrentUserId = () => {
    return identityManager.getCurrentIdentity()?.id || '';
  };

  if (isLoading) {
    return <div className="flex-1 flex items-center justify-center">Loading messages...</div>;
  }

  return (
    <div className="flex flex-col h-full">
      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-1 chat-scrollbar">
        {messages.map((message, index) => {
          const isOwn = message.senderId === getCurrentUserId();
          const previousMessage = index > 0 ? messages[index - 1] : null;
          const nextMessage = index < messages.length - 1 ? messages[index + 1] : null;
          
          const isGrouped = shouldGroupWithPrevious(message, previousMessage);
          const isLastInGroup = !nextMessage || !shouldGroupWithPrevious(nextMessage, message);
          const showTimestamp = shouldShowTimestamp(message, previousMessage);
          
          return (
            <div key={message.id} className="space-y-1">
              {/* Timestamp separator */}
              {showTimestamp && (
                <div className="flex justify-center my-4">
                  <div className="bg-background/80 backdrop-blur-sm px-3 py-1 rounded-full border border-border/50">
                    <span className="text-xs text-muted-foreground">
                      {formatMessageTime(message.timestamp)}
                    </span>
                  </div>
                </div>
              )}
              
              {/* Message bubble */}
              <MessageBubble
                message={{
                  id: message.id,
                  content: message.content,
                  type: message.type as any,
                  sender: isOwn ? 'me' : 'other',
                  timestamp: new Date(message.timestamp).toLocaleTimeString([], { 
                    hour: '2-digit', 
                    minute: '2-digit' 
                  }),
                  status: message.status,
                  reactions: []
                }}
                showAvatar={!isGrouped}
                isLastInGroup={isLastInGroup}
                contactName={contactName}
                onToggleReaction={() => {
                  // Placeholder for future implementation
                  console.log('Reaction toggled - needs backend integration');
                }}
              />
            </div>
          );
        })}
        
        {/* Typing Indicator */}
        <TypingIndicator 
          contactName={contactName}
          isVisible={isContactTyping}
        />
        
        <div ref={messagesEndRef} />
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