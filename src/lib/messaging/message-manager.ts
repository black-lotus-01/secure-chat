import { DoubleRatchet, X3DHKeyExchange, EncryptedMessage } from './double-ratchet';
import { identityManager, Contact } from '../identity/identity-manager';
import { encryptedStorage } from '../storage/encrypted-storage';
import { generateId } from '../utils/id';

export interface Message {
  id: string;
  conversationId: string;
  senderId: string;
  content: string;
  timestamp: number;
  type: 'text' | 'file' | 'image' | 'audio' | 'video' | 'receipt' | 'typing';
  status: 'sending' | 'sent' | 'delivered' | 'read' | 'failed';
  replyTo?: string;
  reactions?: { [userId: string]: string };
  metadata?: any;
  receiptType?: 'delivered' | 'read';
  originalMessageId?: string;
  isTyping?: boolean;
}

export interface Conversation {
  id: string;
  contactId: string;
  lastMessage?: Message;
  unreadCount: number;
  ratchetState?: any;
  established: boolean;
}

class MessageManager {
  private ratchets: Map<string, DoubleRatchet> = new Map();
  private conversations: Map<string, Conversation> = new Map();
  private typingIndicators: Map<string, { contactId: string; timestamp: number }> = new Map();
  private typingTimeouts: Map<string, NodeJS.Timeout> = new Map();

  /**
   * Initialize a conversation with a contact
   */
  async initializeConversation(contactId: string): Promise<string> {
    const contact = await identityManager.getContact(contactId);
    if (!contact) throw new Error('Contact not found');

    const identity = identityManager.getCurrentIdentity();
    if (!identity) throw new Error('No identity available');

    const conversationId = generateId();

    // Perform X3DH key exchange
    const myEphemeralKey = crypto.getRandomValues(new Uint8Array(32));
    
    // For demo purposes, we'll simulate the key exchange
    // In a real implementation, this would involve exchanging pre-keys
    const sharedSecret = X3DHKeyExchange.performX3DH(
      Buffer.from(identity.x25519KeyPair.privateKey, 'base64'),
      myEphemeralKey,
      Buffer.from(contact.x25519PublicKey, 'base64'),
      Buffer.from(contact.x25519PublicKey, 'base64') // Using the same key for demo
    );

    // Initialize double ratchet
    const ratchet = new DoubleRatchet(sharedSecret);
    this.ratchets.set(conversationId, ratchet);

    // Create conversation
    const conversation: Conversation = {
      id: conversationId,
      contactId,
      unreadCount: 0,
      ratchetState: ratchet.exportState(),
      established: true
    };

    this.conversations.set(conversationId, conversation);

    // Persist conversation
    await this.saveConversation(conversation);

    return conversationId;
  }

  /**
   * Send an encrypted message
   */
  async sendMessage(
    conversationId: string,
    content: string,
    type: 'text' | 'file' | 'image' | 'audio' | 'video' | 'receipt' | 'typing' = 'text',
    metadata?: any
  ): Promise<Message> {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) throw new Error('Conversation not found');

    const ratchet = this.ratchets.get(conversationId);
    if (!ratchet) throw new Error('Ratchet not initialized');

    const identity = identityManager.getCurrentIdentity();
    if (!identity) throw new Error('No identity available');

    // Create message
    const message: Message = {
      id: generateId(),
      conversationId,
      senderId: identity.id,
      content,
      timestamp: Date.now(),
      type,
      status: 'sending'
    };

    try {
      // Encrypt message content
      const plaintextBytes = new TextEncoder().encode(JSON.stringify({
        content,
        type,
        timestamp: message.timestamp,
        messageId: message.id,
        ...metadata
      }));

      const encryptedMessage = await ratchet.encrypt(plaintextBytes);

      // Store message locally
      await this.storeMessage(message);

      // Update conversation
      conversation.lastMessage = message;
      await this.saveConversation(conversation);

      // Here we would send the encrypted message via P2P network
      // For now, we'll just mark it as sent
      message.status = 'sent';
      await this.updateMessageStatus(message.id, 'sent');

      return message;
    } catch (error) {
      console.error('Failed to send message:', error);
      message.status = 'failed';
      await this.updateMessageStatus(message.id, 'failed');
      throw error;
    }
  }

  /**
   * Receive and decrypt a message
   */
  async receiveMessage(conversationId: string, encryptedMessage: EncryptedMessage): Promise<Message> {
    const conversation = this.conversations.get(conversationId);
    if (!conversation) throw new Error('Conversation not found');

    const ratchet = this.ratchets.get(conversationId);
    if (!ratchet) throw new Error('Ratchet not initialized');

    try {
      // Decrypt message
      const decryptedBytes = await ratchet.decrypt(encryptedMessage);
      const decryptedData = JSON.parse(new TextDecoder().decode(decryptedBytes));

      // Create message object
      const message: Message = {
        id: decryptedData.messageId,
        conversationId,
        senderId: conversation.contactId, // Assuming message is from the contact
        content: decryptedData.content,
        timestamp: decryptedData.timestamp,
        type: decryptedData.type,
        status: 'delivered',
        receiptType: decryptedData.receiptType,
        originalMessageId: decryptedData.originalMessageId
      };

      // Handle receipt messages
      if (message.type === 'receipt' && message.originalMessageId) {
        await this.processDeliveryReceipt(message);
        return message; // Don't store receipt messages in chat history
      }

      // Handle typing indicators
      if (message.type === 'typing') {
        this.handleTypingIndicator(conversationId, message.senderId, message.metadata?.isTyping || false);
        return message; // Don't store typing indicators in chat history
      }

      // Store regular message
      await this.storeMessage(message);

      // Update conversation
      conversation.lastMessage = message;
      conversation.unreadCount++;
      await this.saveConversation(conversation);

      // Send delivery receipt automatically
      await this.sendDeliveryReceipt(conversationId, message.id, 'delivered');

      return message;
    } catch (error) {
      console.error('Failed to decrypt message:', error);
      throw error;
    }
  }

  /**
   * Get messages for a conversation
   */
  async getMessages(conversationId: string, limit: number = 50): Promise<Message[]> {
    try {
      // For now, we'll load from encrypted storage
      // In a full implementation, this would be more sophisticated
      const storedMessages = await encryptedStorage.getMessages(conversationId, limit);
      
      return storedMessages.map(stored => ({
        id: stored.id,
        conversationId: stored.conversationId,
        senderId: stored.sender,
        content: stored.encryptedContent, // This would be decrypted content
        timestamp: stored.timestamp,
        type: stored.type as any,
        status: 'delivered' as const
      }));
    } catch (error) {
      console.error('Failed to load messages:', error);
      return [];
    }
  }

  /**
   * Get all conversations
   */
  async getConversations(): Promise<Conversation[]> {
    return Array.from(this.conversations.values());
  }

  /**
   * Mark messages as read
   */
  async markAsRead(conversationId: string): Promise<void> {
    const conversation = this.conversations.get(conversationId);
    if (conversation) {
      // Get all unread messages and send read receipts
      const messages = await this.getMessages(conversationId);
      const unreadMessages = messages.filter(msg => 
        msg.senderId !== identityManager.getCurrentIdentity()?.id && 
        msg.status !== 'read'
      );

      // Send read receipts for unread messages
      for (const message of unreadMessages) {
        await this.sendDeliveryReceipt(conversationId, message.id, 'read');
      }

      conversation.unreadCount = 0;
      await this.saveConversation(conversation);
    }
  }

  /**
   * Update message status
   */
  async updateMessageStatus(messageId: string, status: Message['status']): Promise<void> {
    // Implementation would update the message status in storage
    console.log(`Updated message ${messageId} status to ${status}`);
  }

  /**
   * Store message in encrypted storage
   */
  private async storeMessage(message: Message): Promise<void> {
    try {
      await encryptedStorage.storeMessage({
        id: message.id,
        conversationId: message.conversationId,
        encryptedContent: message.content, // This would be encrypted
        timestamp: message.timestamp,
        sender: message.senderId,
        type: message.type,
        metadata: message.metadata
      });
    } catch (error) {
      console.error('Failed to store message:', error);
    }
  }

  /**
   * Save conversation state
   */
  private async saveConversation(conversation: Conversation): Promise<void> {
    // Update ratchet state
    const ratchet = this.ratchets.get(conversation.id);
    if (ratchet) {
      conversation.ratchetState = ratchet.exportState();
    }

    // Here we would persist the conversation to encrypted storage
    console.log('Saved conversation:', conversation.id);
  }

  /**
   * Send delivery receipt
   */
  async sendDeliveryReceipt(conversationId: string, originalMessageId: string, receiptType: 'delivered' | 'read'): Promise<void> {
    try {
      await this.sendMessage(conversationId, '', 'receipt', {
        receiptType,
        originalMessageId
      });
    } catch (error) {
      console.error('Failed to send delivery receipt:', error);
    }
  }

  /**
   * Process delivery receipt
   */
  private async processDeliveryReceipt(receiptMessage: Message): Promise<void> {
    if (!receiptMessage.originalMessageId || !receiptMessage.receiptType) return;

    // Update the original message status
    await this.updateMessageStatus(receiptMessage.originalMessageId, 
      receiptMessage.receiptType === 'delivered' ? 'delivered' : 'read'
    );

    console.log(`Processed ${receiptMessage.receiptType} receipt for message ${receiptMessage.originalMessageId}`);
  }

  /**
   * Send typing indicator
   */
  async sendTypingIndicator(conversationId: string, isTyping: boolean): Promise<void> {
    try {
      await this.sendMessage(conversationId, '', 'typing', { isTyping });
    } catch (error) {
      console.error('Failed to send typing indicator:', error);
    }
  }

  /**
   * Handle typing indicator
   */
  handleTypingIndicator(conversationId: string, contactId: string, isTyping: boolean): void {
    const key = `${conversationId}-${contactId}`;
    
    if (isTyping) {
      // Set typing indicator
      this.typingIndicators.set(key, {
        contactId,
        timestamp: Date.now()
      });

      // Clear existing timeout
      const existingTimeout = this.typingTimeouts.get(key);
      if (existingTimeout) {
        clearTimeout(existingTimeout);
      }

      // Set timeout to clear typing indicator after 3 seconds
      const timeout = setTimeout(() => {
        this.typingIndicators.delete(key);
        this.typingTimeouts.delete(key);
      }, 3000);

      this.typingTimeouts.set(key, timeout);
    } else {
      // Clear typing indicator immediately
      this.typingIndicators.delete(key);
      const timeout = this.typingTimeouts.get(key);
      if (timeout) {
        clearTimeout(timeout);
        this.typingTimeouts.delete(key);
      }
    }
  }

  /**
   * Check if contact is typing
   */
  isContactTyping(conversationId: string, contactId: string): boolean {
    const key = `${conversationId}-${contactId}`;
    const indicator = this.typingIndicators.get(key);
    
    if (!indicator) return false;
    
    // Check if typing indicator is still valid (within 3 seconds)
    return Date.now() - indicator.timestamp < 3000;
  }

  /**
   * Get all typing contacts for a conversation
   */
  getTypingContacts(conversationId: string): string[] {
    const typingContacts: string[] = [];
    
    for (const [key, indicator] of this.typingIndicators.entries()) {
      if (key.startsWith(conversationId) && Date.now() - indicator.timestamp < 3000) {
        typingContacts.push(indicator.contactId);
      }
    }
    
    return typingContacts;
  }

  /**
   * Load conversations from storage
   */
  async loadConversations(): Promise<void> {
    // Implementation would load conversations from encrypted storage
    // and restore ratchet states
    console.log('Loading conversations from storage...');
  }
}

export const messageManager = new MessageManager();