import { useCallback, useRef } from 'react';
import { messageManager } from '@/lib/messaging/message-manager';

interface UseTypingIndicatorProps {
  conversationId: string;
  enabled?: boolean;
}

export function useTypingIndicator({ conversationId, enabled = true }: UseTypingIndicatorProps) {
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isTypingRef = useRef(false);

  const startTyping = useCallback(async () => {
    if (!enabled || !conversationId) return;

    // Send typing indicator if not already typing
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      await messageManager.sendTypingIndicator(conversationId, true);
    }

    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    // Set timeout to stop typing after 1 second of inactivity
    typingTimeoutRef.current = setTimeout(async () => {
      if (isTypingRef.current) {
        isTypingRef.current = false;
        await messageManager.sendTypingIndicator(conversationId, false);
      }
    }, 1000);
  }, [conversationId, enabled]);

  const stopTyping = useCallback(async () => {
    if (!enabled || !conversationId) return;

    // Clear timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }

    // Send stop typing indicator if currently typing
    if (isTypingRef.current) {
      isTypingRef.current = false;
      await messageManager.sendTypingIndicator(conversationId, false);
    }
  }, [conversationId, enabled]);

  return {
    startTyping,
    stopTyping
  };
}