import { useState, useEffect, useCallback, useRef } from 'react';
import { offlineMessageManager, OfflineMessage, MessageDeliveryStatus } from '@/lib/messaging/offline-message-manager';
import { useToast } from './use-toast';

interface UseOfflineMessagingProps {
  conversationId?: string;
  contactId?: string;
  autoSync?: boolean;
}

interface ConnectionStatus {
  isOnline: boolean;
  isConnectedToRelay: boolean;
  lastSyncAt?: number;
  queuedMessageCount: number;
}

export function useOfflineMessaging({
  conversationId,
  contactId,
  autoSync = true
}: UseOfflineMessagingProps = {}) {
  const [messages, setMessages] = useState<OfflineMessage[]>([]);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>({
    isOnline: navigator.onLine,
    isConnectedToRelay: false,
    queuedMessageCount: 0
  });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();
  const syncIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Load messages for conversation
  const loadMessages = useCallback(async () => {
    if (!conversationId) return;
    
    setIsLoading(true);
    setError(null);
    
    try {
      const loadedMessages = await offlineMessageManager.getMessages(conversationId);
      setMessages(loadedMessages);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to load messages';
      setError(errorMessage);
      toast({
        title: 'Error',
        description: errorMessage,
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  }, [conversationId, toast]);

  // Send message
  const sendMessage = useCallback(async (
    content: string,
    type: OfflineMessage['type'] = 'text',
    metadata?: any,
    replyTo?: string
  ) => {
    if (!contactId) {
      throw new Error('No contact ID provided');
    }

    try {
      // Send via offline message manager with delivery tracking
      const message = await offlineMessageManager.sendMessage(
        contactId,
        content,
        type,
        metadata,
        replyTo,
        (status) => {
          // Update message status in real-time
          setMessages(prev => prev.map(msg => 
            msg.id === message.id 
              ? { ...msg, status: status.status }
              : msg
          ));
          // Show toast when a queued message is being retried
          if (status.status === 'queued' && status.attempts && status.attempts > 0) {
            toast({
              title: 'Retry Scheduled',
              description: `Message retry attempt ${status.attempts} scheduled`,
              variant: 'default'
            });
          }
        }
      );

      // Add to local messages immediately for optimistic UI
      setMessages(prev => [...prev, message]);

      // Show toast if message is queued for offline delivery
      if (message.status === 'queued') {
        toast({
          title: 'Message Queued',
          description: 'Message will be sent when connection is restored',
          variant: 'default'
        });
      }

      return message;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to send message';
      toast({
        title: 'Send Failed',
        description: errorMessage,
        variant: 'destructive'
      });
      throw err;
    }
  }, [contactId, toast]);

  // Mark messages as read
  const markAsRead = useCallback(async () => {
    if (!conversationId) return;
    
    try {
      await offlineMessageManager.markMessagesAsRead(conversationId);
      // Reload messages to reflect read status
      await loadMessages();
    } catch (err) {
      console.error('Failed to mark messages as read:', err);
    }
  }, [conversationId, loadMessages]);

  // Force sync messages
  const syncMessages = useCallback(async () => {
    setIsLoading(true);
    try {
      await offlineMessageManager.forceSyncNow();
      
      // Fetch new incoming messages
      const newMessages = await offlineMessageManager.fetchIncomingMessages();
      if (newMessages.length > 0) {
        toast({
          title: 'New Messages',
          description: `Received ${newMessages.length} new message${newMessages.length > 1 ? 's' : ''}`,
        });
      }
      
      // Reload conversation messages
      await loadMessages();
      
      // Update connection status
      updateConnectionStatus();
    } catch (err) {
      console.error('Sync failed:', err);
      toast({
        title: 'Sync Failed',
        description: 'Failed to sync messages',
        variant: 'destructive'
      });
    } finally {
      setIsLoading(false);
    }
  }, [loadMessages, toast]);

  // Update connection status
  const updateConnectionStatus = useCallback(() => {
    setConnectionStatus({
      isOnline: offlineMessageManager.isConnected(),
      isConnectedToRelay: offlineMessageManager.isConnected(), // Simplified for now
      lastSyncAt: Date.now(),
      queuedMessageCount: offlineMessageManager.getQueuedMessageCount()
    });
  }, []);

  // Get message delivery status
  const getDeliveryStatus = useCallback(async (messageIds: string[]): Promise<MessageDeliveryStatus[]> => {
    try {
      return await offlineMessageManager.getMessageDeliveryStatus(messageIds);
    } catch (err) {
      console.error('Failed to get delivery status:', err);
      return [];
    }
  }, []);

  // Get conversation statistics
  const getConversationStats = useCallback(async () => {
    if (!conversationId) return null;
    
    try {
      return await offlineMessageManager.getConversationStats(conversationId);
    } catch (err) {
      console.error('Failed to get conversation stats:', err);
      return null;
    }
  }, [conversationId]);

  // Setup connection status monitoring
  useEffect(() => {
    const handleOnline = () => {
      updateConnectionStatus();
      if (autoSync) {
        syncMessages();
      }
    };

    const handleOffline = () => {
      updateConnectionStatus();
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Initial status update
    updateConnectionStatus();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [updateConnectionStatus, syncMessages, autoSync]);

  // Auto-sync setup
  useEffect(() => {
    if (!autoSync) return;

    // Set up periodic sync when online
    const startPeriodicSync = () => {
      if (syncIntervalRef.current) {
        clearInterval(syncIntervalRef.current);
      }

      syncIntervalRef.current = setInterval(() => {
        if (offlineMessageManager.isConnected()) {
          syncMessages();
        }
      }, 30000); // Sync every 30 seconds
    };

    startPeriodicSync();

    return () => {
      if (syncIntervalRef.current) {
        clearInterval(syncIntervalRef.current);
      }
    };
  }, [autoSync, syncMessages]);

  // Load messages on conversation change
  useEffect(() => {
    if (conversationId) {
      loadMessages();
    }
  }, [conversationId, loadMessages]);

  // Update message status in real-time
  useEffect(() => {
    if (!conversationId) return;

    const interval = setInterval(async () => {
      const messageIds = messages.map(msg => msg.id);
      if (messageIds.length > 0) {
        const statuses = await getDeliveryStatus(messageIds);
        
        // Update message statuses
        setMessages(prev => prev.map(msg => {
          const status = statuses.find(s => s.messageId === msg.id);
          return status ? { ...msg, status: status.status } : msg;
        }));
      }
    }, 10000); // Check every 10 seconds

    return () => clearInterval(interval);
  }, [conversationId, messages, getDeliveryStatus]);

  return {
    // Data
    messages,
    connectionStatus,
    isLoading,
    error,

    // Actions
    sendMessage,
    markAsRead,
    syncMessages,
    loadMessages,
    getDeliveryStatus,
    getConversationStats,

    // Utils
    isOnline: connectionStatus.isOnline,
    hasQueuedMessages: connectionStatus.queuedMessageCount > 0
  };
}