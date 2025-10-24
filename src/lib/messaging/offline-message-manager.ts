import { identityManager, Contact } from '../identity/identity-manager';
import { encryptedStorage } from '../storage/encrypted-storage';
import { generateId } from '../utils/id';
import { RelayClient } from '../relay/relay-client';
import { supabase } from '@/integrations/supabase/client';
import { privacyManager } from './privacy-manager';

export interface OfflineMessage {
  id: string;
  conversationId: string;
  senderId: string;
  recipientId: string;
  content: string;
  timestamp: number;
  // Message type. In addition to regular content types, we support a
  // special 'reaction' message used to synchronise emoji reactions
  // across devices. Reaction messages carry an emoji in the `content`
  // field and metadata describing the target message and whether the
  // reaction was added or removed.
  type: 'text' | 'file' | 'image' | 'audio' | 'video' | 'receipt' | 'typing' | 'reaction';
  status: 'sending' | 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'expired';
  replyTo?: string;
  reactions?: { [userId: string]: string };
  metadata?: any;
  receiptType?: 'delivered' | 'read';
  originalMessageId?: string;
  isTyping?: boolean;
  encryptedContent?: string;
  relayMessageId?: string;
  relayMessageHash?: string;
  retryCount: number;
  maxRetries: number;
  nextRetryAt?: number;
  expiresAt: number;
  onDeliveryUpdate?: (status: MessageDeliveryStatus) => void;
}

export interface MessageDeliveryStatus {
  messageId: string;
  status: OfflineMessage['status'];
  timestamp?: number;
  deliveredAt?: number;
  readAt?: number;
  attempts?: number;
  error?: string;
}

class OfflineMessageManager {
  private messageQueue: Map<string, OfflineMessage> = new Map();
  private syncInterval: NodeJS.Timeout | null = null;
  private isOnline: boolean = navigator.onLine;
  private deviceId: string = '';
  private relayClient: RelayClient | null = null;
  private deliveryCallbacks: Map<string, (status: MessageDeliveryStatus) => void> = new Map();

  private isInitialized: boolean = false;
  private initializationPromise: Promise<void> | null = null;

  /**
   * Determine whether there are queued messages waiting for delivery.
   * This helper allows us to adjust the sync interval dynamically.
   */
  private hasQueuedMessages(): boolean {
    for (const msg of this.messageQueue.values()) {
      if (msg.status === 'queued') return true;
    }
    return false;
  }

  /**
   * Adjust the periodic sync interval based on whether there are queued
   * messages. When there are queued messages we sync more frequently
   * (every 10 seconds) to attempt delivery. When the queue is empty
   * we revert to the default sync interval (30 seconds). This method
   * clears any existing interval and creates a new one with the
   * appropriate delay.
   */
  private adjustSyncInterval(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }
    const intervalMs = this.hasQueuedMessages() ? 10000 : 30000;
    this.syncInterval = setInterval(() => {
      if (this.isOnline) {
        this.syncPendingMessages();
        this.fetchIncomingMessages();
      }
    }, intervalMs);
  }

  constructor() {
    this.setupOnlineStatusListener();
    this.setupPrivacyIntegration();
  }

  async initialize(): Promise<void> {
    if (this.isInitialized) return;
    if (this.initializationPromise) return this.initializationPromise;

    this.initializationPromise = (async () => {
      const identity = identityManager.getCurrentIdentity();
      if (identity) {
        this.deviceId = identity.id;
        this.relayClient = new RelayClient(this.deviceId);
        await encryptedStorage.initialize();
        this.isInitialized = true;
        this.startMessageSync();
      }
    })();

    return this.initializationPromise;
  }

  /**
   * Setup integration with privacy manager
   */
  private setupPrivacyIntegration(): void {
    // Listen for batched messages ready to be sent
    window.addEventListener('privacy-batch-ready', ((event: CustomEvent) => {
      this.processBatchedMessages(event.detail.batch);
    }) as EventListener);

    // Listen for dummy messages (ignore them in the UI but send via relay)
    window.addEventListener('privacy-dummy-message', ((event: CustomEvent) => {
      this.processDummyMessage(event.detail.message);
    }) as EventListener);
  }

  /**
   * Process batched messages from privacy manager
   */
  private async processBatchedMessages(batch: any[]): Promise<void> {
    for (const processedMessage of batch) {
      // Find the original message in our queue
      const originalMessage = this.messageQueue.get(processedMessage.id);
      if (originalMessage) {
        // Apply routing delay if specified
        if (processedMessage.routingDelay) {
          setTimeout(async () => {
            await this.attemptMessageDelivery(originalMessage);
          }, processedMessage.routingDelay);
        } else {
          await this.attemptMessageDelivery(originalMessage);
        }
      }
    }
  }

  /**
   * Process dummy message (send but don't track)
   */
  private async processDummyMessage(dummyMessage: any): Promise<void> {
    if (!this.relayClient || !this.isOnline) return;

    try {
      // Send dummy message without tracking it in our message queue
      const recipient = dummyMessage.recipientId || 'dummy-recipient';
      await this.relayClient.storeMessage(
        recipient,
        dummyMessage.encryptedContent,
        'dummy',
        1, // 1 hour expiry for dummy messages
        0 // Lowest priority
      );
    } catch (error) {
      // Silently ignore dummy message failures
      console.debug('Dummy message send failed (expected):', error);
    }
  }

  private setupOnlineStatusListener(): void {
    window.addEventListener('online', () => {
      this.isOnline = true;
      this.handleConnectionRestored();
    });

    window.addEventListener('offline', () => {
      this.isOnline = false;
    });
  }

  private startMessageSync(): void {
    // Start with an interval based on whether there are queued messages
    this.adjustSyncInterval();
  }

  /**
   * Send a message with offline support
   */
  async sendMessage(
    recipientId: string,
    content: string,
    type: OfflineMessage['type'] = 'text',
    metadata?: any,
    replyTo?: string,
    onDeliveryUpdate?: (status: MessageDeliveryStatus) => void
  ): Promise<OfflineMessage> {
    await this.initialize();
    
    const identity = identityManager.getCurrentIdentity();
    if (!identity) throw new Error('No identity available');

    const message: OfflineMessage = {
      id: generateId(),
      conversationId: this.getConversationId(identity.id, recipientId),
      senderId: identity.id,
      recipientId,
      content,
      timestamp: Date.now(),
      type,
      status: 'sending',
      metadata,
      replyTo,
      retryCount: 0,
      maxRetries: 5,
      expiresAt: Date.now() + (24 * 60 * 60 * 1000) // 24 hours TTL
    };

    // Store delivery callback if provided
    if (onDeliveryUpdate) {
      this.deliveryCallbacks.set(message.id, onDeliveryUpdate);
    }

    // Store message locally first
    await this.storeMessage(message);
    this.messageQueue.set(message.id, message);

    // Process through privacy manager for padding, batching, etc.
    try {
      const processedMessage = await privacyManager.processOutgoingMessage(
        content,
        recipientId,
        type,
        type === 'text' ? 1 : 2 // Higher priority for media messages
      );
      
      // Update message with processed content
      message.encryptedContent = processedMessage.encryptedContent;
      
      // If message should be batched, it will be handled by privacy events
      if (processedMessage.isBatched) {
        message.status = 'queued';
        await this.updateMessageStatus(message.id, 'queued');
        return message;
      }
    } catch (error) {
      console.error('Privacy processing failed, sending directly:', error);
    }

    // Try to send immediately if online (for unbatched messages)
    if (this.isOnline) {
      await this.attemptMessageDelivery(message);
    } else {
      // Queue for later delivery
      message.status = 'queued';
      await this.updateMessageStatus(message.id, 'queued');
      // Notify the caller that the message has been queued for delivery
      const queueCallback = this.deliveryCallbacks.get(message.id);
      if (queueCallback) {
        queueCallback({
          messageId: message.id,
          status: 'queued',
          timestamp: Date.now(),
          attempts: 0
        });
      }
    }

    // Adjust sync interval based on queue
    this.adjustSyncInterval();

    return message;
  }

  /**
   * Attempt to deliver a message via relay
   */
  private async attemptMessageDelivery(message: OfflineMessage): Promise<void> {
    if (!this.relayClient) {
      throw new Error('Relay client not initialized');
    }
    
    try {
      // Encrypt message content
      const contact = await identityManager.getContact(message.recipientId);
      if (!contact) throw new Error('Contact not found');

      const sharedSecret = await identityManager.generateSharedSecret(message.recipientId);
      if (!sharedSecret) throw new Error('Failed to generate shared secret');

      const messageData = JSON.stringify({
        id: message.id,
        content: message.content,
        type: message.type,
        timestamp: message.timestamp,
        senderId: message.senderId,
        metadata: message.metadata,
        replyTo: message.replyTo
      });

      // Use relay client to send message via Supabase functions
      const result = await this.relayClient.storeMessage(
        message.recipientId,
        messageData,
        message.type,
        24, // 24 hours expiry
        1, // Normal priority
        { originalMessageId: message.id }
      );

      if (!result.success) throw new Error(result.error);
      const relayMessageId = result.messageId;

      // Update message status
      message.status = 'sent';
      message.relayMessageId = relayMessageId;
      await this.updateMessageStatus(message.id, 'sent');

      // Notify delivery callback
      const callback = this.deliveryCallbacks.get(message.id);
      if (callback) {
        callback({
          messageId: message.id,
          status: 'sent',
          timestamp: Date.now(),
          deliveredAt: Date.now(),
          attempts: message.retryCount + 1
        });
      }
      
      // Also call onDeliveryUpdate if provided
      if (message.onDeliveryUpdate) {
        message.onDeliveryUpdate({
          messageId: message.id,
          status: 'sent',
          timestamp: Date.now(),
          attempts: message.retryCount + 1
        });
      }

      // Remove from retry queue
      this.messageQueue.delete(message.id);

    } catch (error) {
      console.error('Failed to deliver message:', error);
      message.retryCount++;
      
      if (message.retryCount >= message.maxRetries) {
        message.status = 'failed';
        await this.updateMessageStatus(message.id, 'failed');
        
        // Notify delivery callback of failure
        const callback = this.deliveryCallbacks.get(message.id);
        if (callback) {
          callback({
            messageId: message.id,
            status: 'failed',
            timestamp: Date.now(),
            attempts: message.retryCount,
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }
        
        // Also call onDeliveryUpdate if provided
        if (message.onDeliveryUpdate) {
          message.onDeliveryUpdate({
            messageId: message.id,
            status: 'failed',
            timestamp: Date.now(),
            attempts: message.retryCount,
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }
        
        this.messageQueue.delete(message.id);
      } else {
        // Schedule retry with exponential backoff
        const backoffMs = Math.min(1000 * Math.pow(2, message.retryCount), 300000); // Max 5 min
        message.nextRetryAt = Date.now() + backoffMs;
        message.status = 'queued';
        await this.updateMessageStatus(message.id, 'queued');
        
        // Notify of retry attempt
        if (message.onDeliveryUpdate) {
          message.onDeliveryUpdate({
            messageId: message.id,
            status: 'queued',
            timestamp: Date.now(),
            attempts: message.retryCount
          });
        }
      }
    }
  }

  /**
   * Sync pending messages when connection is restored
   */
  private async handleConnectionRestored(): Promise<void> {
    console.log('Connection restored, syncing pending messages...');
    await this.syncPendingMessages();
    await this.fetchIncomingMessages();

    // Adjust sync interval after connection restored (queued messages may remain)
    this.adjustSyncInterval();
  }

  /**
   * Sync all pending messages
   */
  private async syncPendingMessages(): Promise<void> {
    const now = Date.now();
    
    for (const [messageId, message] of this.messageQueue.entries()) {
      // Skip if not ready for retry yet
      if (message.nextRetryAt && message.nextRetryAt > now) continue;
      
      // Check if message has expired
      if (message.expiresAt < now) {
        message.status = 'expired';
        await this.updateMessageStatus(messageId, 'expired');
        this.messageQueue.delete(messageId);
        continue;
      }

      // Attempt delivery
      await this.attemptMessageDelivery(message);
    }
  }

  /**
   * Fetch incoming messages from relay
   */
  async fetchIncomingMessages(): Promise<OfflineMessage[]> {
    await this.initialize();
    
    if (!this.relayClient) {
      console.warn('Relay client not initialized');
      return [];
    }
    
    try {
      const result = await this.relayClient.getMessages();
      if (!result.success) throw new Error(result.error);
      
      const incomingMessages: OfflineMessage[] = [];

      for (const relayMessage of result.messages) {
        try {
          // Skip dummy messages
          if (relayMessage.content_type === 'dummy') {
            continue;
          }
          
          // Process through privacy manager for unpadding, metadata stripping
          const processed = await privacyManager.processIncomingMessage(
            relayMessage.encrypted_content,
            relayMessage.sender_device_id
          );
          
          // Parse the processed content
          const messageData = JSON.parse(processed.content);
          
          // If the message is a delivery receipt, update the status of the original message
          if (messageData.type === 'receipt' && messageData.metadata?.receiptType && messageData.metadata?.originalMessageId) {
            const receiptType: 'delivered' | 'read' = messageData.metadata.receiptType;
            const originalId: string = messageData.metadata.originalMessageId;
            // Update the original message status
            await this.updateMessageStatus(originalId, receiptType);

            // Notify callback about status update
            const callback = this.deliveryCallbacks.get(originalId);
            if (callback) {
              callback({
                messageId: originalId,
                status: receiptType,
                timestamp: Date.now(),
                deliveredAt: receiptType === 'delivered' ? Date.now() : undefined,
                readAt: receiptType === 'read' ? Date.now() : undefined
              });
            }

            // Skip storing the receipt message in chat history
            continue;
          }

          const message: OfflineMessage = {
            id: messageData.id,
            conversationId: this.getConversationId(messageData.senderId, this.deviceId),
            senderId: messageData.senderId,
            recipientId: this.deviceId,
            content: messageData.content,
            timestamp: messageData.timestamp,
            type: messageData.type,
            status: 'delivered',
            metadata: { ...messageData.metadata, ...processed.metadata },
            replyTo: messageData.replyTo,
            retryCount: 0,
            maxRetries: 0,
            expiresAt: new Date(relayMessage.expires_at).getTime()
          };

          // Store message locally
          await this.storeMessage(message);
          incomingMessages.push(message);

          // Send delivery confirmation
          await this.sendDeliveryReceipt(message.id, message.senderId, 'delivered');

        } catch (error) {
          console.error('Failed to process incoming message:', error);
        }
      }

      return incomingMessages;
    } catch (error) {
      console.error('Failed to fetch incoming messages:', error);
      return [];
    }
  }

  /**
   * Send delivery receipt
   */
  async sendDeliveryReceipt(
    originalMessageId: string,
    recipientId: string,
    receiptType: 'delivered' | 'read'
  ): Promise<void> {
    try {
      await this.sendMessage(
        recipientId,
        '',
        'receipt',
        {
          receiptType,
          originalMessageId
        }
      );
    } catch (error) {
      console.error('Failed to send delivery receipt:', error);
    }
  }

  /**
   * Mark messages as read
   */
  async markMessagesAsRead(conversationId: string): Promise<void> {
    try {
      const messages = await this.getMessages(conversationId);
      const identity = identityManager.getCurrentIdentity();
      
      if (!identity) return;

      const unreadMessages = messages.filter(msg => 
        msg.senderId !== identity.id && 
        msg.status !== 'read' &&
        msg.type !== 'receipt'
      );

      for (const message of unreadMessages) {
        await this.sendDeliveryReceipt(message.id, message.senderId, 'read');
        await this.updateMessageStatus(message.id, 'read');
      }
    } catch (error) {
      console.error('Failed to mark messages as read:', error);
    }
  }

  /**
   * Get messages for a conversation
   */
  async getMessages(conversationId: string, limit: number = 50): Promise<OfflineMessage[]> {
    await this.initialize();
    
    try {
      const storedMessages = await encryptedStorage.getMessages(conversationId, limit);
      
      return storedMessages.map(stored => ({
        id: stored.id,
        conversationId: stored.conversationId,
        senderId: stored.sender,
        recipientId: '', // Will be filled from conversation context
        content: stored.encryptedContent,
        timestamp: stored.timestamp,
        type: stored.type as any,
        status: 'delivered' as const,
        retryCount: 0,
        maxRetries: 0,
        expiresAt: stored.timestamp + (24 * 60 * 60 * 1000)
      }));
    } catch (error) {
      console.error('Failed to load messages:', error);
      return [];
    }
  }

  /**
   * Get delivery status for messages
   */
  async getMessageDeliveryStatus(messageIds: string[]): Promise<MessageDeliveryStatus[]> {
    try {
      // Query delivery confirmations from Supabase
      const { data, error } = await supabase
        .from('delivery_confirmations')
        .select('*')
        .in('message_id', messageIds);

      if (error) throw error;

      return data.map(confirmation => ({
        messageId: confirmation.message_id,
        status: 'delivered',
        deliveredAt: new Date(confirmation.confirmed_at).getTime(),
        readAt: confirmation.delivery_metadata && 
                typeof confirmation.delivery_metadata === 'object' && 
                'readAt' in confirmation.delivery_metadata ? 
                confirmation.delivery_metadata.readAt as number : undefined
      }));
    } catch (error) {
      console.error('Failed to get delivery status:', error);
      return [];
    }
  }

  /**
   * Get conversation statistics
   */
  async getConversationStats(conversationId: string): Promise<{
    totalMessages: number;
    unreadCount: number;
    lastMessageAt?: number;
    deliveryRate: number;
  }> {
    try {
      const messages = await this.getMessages(conversationId);
      const identity = identityManager.getCurrentIdentity();
      
      if (!identity) {
        return { totalMessages: 0, unreadCount: 0, deliveryRate: 0 };
      }

      const totalMessages = messages.length;
      const unreadCount = messages.filter(msg => 
        msg.senderId !== identity.id && msg.status !== 'read'
      ).length;
      
      const sentMessages = messages.filter(msg => msg.senderId === identity.id);
      const deliveredMessages = sentMessages.filter(msg => 
        ['delivered', 'read'].includes(msg.status)
      );
      
      const deliveryRate = sentMessages.length > 0 
        ? deliveredMessages.length / sentMessages.length 
        : 0;

      const lastMessageAt = messages.length > 0 
        ? Math.max(...messages.map(msg => msg.timestamp))
        : undefined;

      return {
        totalMessages,
        unreadCount,
        lastMessageAt,
        deliveryRate
      };
    } catch (error) {
      console.error('Failed to get conversation stats:', error);
      return { totalMessages: 0, unreadCount: 0, deliveryRate: 0 };
    }
  }

  /**
   * Store message locally
   */
  private async storeMessage(message: OfflineMessage): Promise<void> {
    await this.initialize();
    
    try {
      await encryptedStorage.storeMessage({
        id: message.id,
        conversationId: message.conversationId,
        encryptedContent: message.content,
        timestamp: message.timestamp,
        sender: message.senderId,
        type: message.type,
        metadata: {
          status: message.status,
          recipientId: message.recipientId,
          replyTo: message.replyTo,
          reactions: message.reactions,
          relayMessageId: message.relayMessageId
        }
      });
    } catch (error) {
      console.error('Failed to store message:', error);
    }
  }

  /**
   * Update message status
   */
  private async updateMessageStatus(messageId: string, status: OfflineMessage['status']): Promise<void> {
    // Update in memory
    const message = this.messageQueue.get(messageId);
    if (message) {
      message.status = status;
    }

    // Notify callback for any status change so the UI can react
    if (this.deliveryCallbacks.has(messageId)) {
      const callback = this.deliveryCallbacks.get(messageId);
      if (callback) {
        const attempts = status === 'queued' && message ? message.retryCount : undefined;
        callback({
          messageId,
          status,
          deliveredAt: status === 'delivered' ? Date.now() : undefined,
          readAt: status === 'read' ? Date.now() : undefined,
          attempts
        });
      }
    }

    // Update in storage would go here
    console.log(`Updated message ${messageId} status to ${status}`);

    // Adjust sync interval when statuses change (e.g., message delivered or queued)
    this.adjustSyncInterval();
  }

  /**
   * Generate conversation ID from two user IDs
   */
  private getConversationId(userId1: string, userId2: string): string {
    return [userId1, userId2].sort().join('-');
  }

  /**
   * Check if currently online
   */
  isConnected(): boolean {
    return this.isOnline;
  }

  /**
   * Get queued message count
   */
  getQueuedMessageCount(): number {
    return Array.from(this.messageQueue.values())
      .filter(msg => ['queued', 'sending'].includes(msg.status)).length;
  }

  /**
   * Force sync now
   */
  async forceSyncNow(): Promise<void> {
    await this.initialize();
    if (this.isOnline) {
      await this.syncPendingMessages();
      await this.fetchIncomingMessages();
    }
  }

  /**
   * Cleanup expired messages
   */
  async cleanupExpiredMessages(): Promise<void> {
    const now = Date.now();
    const expiredMessages = Array.from(this.messageQueue.values())
      .filter(msg => msg.expiresAt < now);

    for (const message of expiredMessages) {
      message.status = 'expired';
      await this.updateMessageStatus(message.id, 'expired');
      this.messageQueue.delete(message.id);
    }
  }

  /**
   * Shutdown and cleanup
   */
  shutdown(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }
    
    // Clear all delivery callbacks
    this.deliveryCallbacks.clear();
    
    // Shutdown privacy manager
    privacyManager.shutdown();
  }
}

export const offlineMessageManager = new OfflineMessageManager();