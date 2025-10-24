import { generateId } from '../utils/id';
import { encryptStringMessage } from '../crypto/string-encryption';

export interface PrivacySettings {
  messagePadding: {
    enabled: boolean;
    targetSize: number; // Target message size in bytes
    randomPadding: boolean;
  };
  trafficAnalysisProtection: {
    enabled: boolean;
    dummyMessages: boolean;
    dummyMessageInterval: number; // milliseconds
    batchMessages: boolean;
    batchSize: number;
    batchDelay: number; // milliseconds
  };
  metadataMinimization: {
    enabled: boolean;
    stripTimingMetadata: boolean;
    stripSizeMetadata: boolean;
    obfuscatePatterns: boolean;
  };
  routing: {
    useRandomDelays: boolean;
    minDelay: number;
    maxDelay: number;
    multiHopRouting: boolean;
  };
}

export interface ProcessedMessage {
  id: string;
  encryptedContent: string;
  paddedSize: number;
  timestamp: number;
  priority: number;
  isBatched: boolean;
  batchId?: string;
  routingDelay?: number;
  /**
   * Recipient identifier used for dummy messages. For regular user messages,
   * this field is omitted because the offline message manager already knows
   * the recipient. Including it for dummy messages allows the relay to
   * route them to a synthetic recipient, reducing distinguishability.
   */
  recipientId?: string;
}

class PrivacyManager {
  private settings: PrivacySettings = {
    messagePadding: {
      enabled: true,
      targetSize: 1024, // 1KB
      randomPadding: true
    },
    trafficAnalysisProtection: {
      enabled: true,
      dummyMessages: true,
      dummyMessageInterval: 300000, // 5 minutes
      batchMessages: true,
      batchSize: 5,
      batchDelay: 10000 // 10 seconds
    },
    metadataMinimization: {
      enabled: true,
      stripTimingMetadata: true,
      stripSizeMetadata: true,
      obfuscatePatterns: true
    },
    routing: {
      useRandomDelays: true,
      minDelay: 100,
      maxDelay: 2000,
      multiHopRouting: false
    }
  };

  private messageBatch: ProcessedMessage[] = [];
  private batchTimer: NodeJS.Timeout | null = null;
  private dummyMessageTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.loadSettings();
    this.startDummyMessageScheduler();
  }

  /**
   * Process outgoing message with privacy protections
   */
  async processOutgoingMessage(
    content: string,
    recipientId: string,
    messageType: string = 'text',
    priority: number = 1
  ): Promise<ProcessedMessage> {
    let processedContent = content;
    
    // Apply message padding
    if (this.settings.messagePadding.enabled) {
      processedContent = this.addMessagePadding(content);
    }

    // Encrypt the padded content
    const encryptedContent = await encryptStringMessage(processedContent, recipientId);
    
    // Create processed message
    const processedMessage: ProcessedMessage = {
      id: generateId(),
      encryptedContent,
      paddedSize: new TextEncoder().encode(processedContent).length,
      timestamp: this.settings.metadataMinimization.stripTimingMetadata 
        ? this.obfuscateTimestamp() 
        : Date.now(),
      priority,
      isBatched: false
    };

    // For dummy messages, include the recipientId so the offline message
    // manager can route it correctly. For user messages, the manager
    // already knows the recipient and does not need this field.
    if (messageType === 'dummy') {
      processedMessage.recipientId = recipientId;
    }

    // Apply routing delays
    if (this.settings.routing.useRandomDelays) {
      processedMessage.routingDelay = this.calculateRoutingDelay();
    }

    // Check if message should be batched
    if (this.settings.trafficAnalysisProtection.batchMessages && priority <= 2) {
      return await this.addToBatch(processedMessage);
    }

    return processedMessage;
  }

  /**
   * Process incoming message with privacy protections
   */
  async processIncomingMessage(
    encryptedContent: string,
    senderId: string
  ): Promise<{ content: string; metadata: any }> {
    // Decrypt content first
    // Note: This would use the appropriate decryption method
    let content = encryptedContent; // Placeholder - would decrypt here
    
    // Remove padding if present
    if (this.settings.messagePadding.enabled) {
      content = this.removePadding(content);
    }

    // Strip metadata if configured
    const metadata: any = {};
    if (!this.settings.metadataMinimization.stripTimingMetadata) {
      metadata.originalTimestamp = Date.now();
    }
    if (!this.settings.metadataMinimization.stripSizeMetadata) {
      metadata.originalSize = content.length;
    }

    return { content, metadata };
  }

  /**
   * Add message padding to obscure real content size
   */
  private addMessagePadding(content: string): string {
    const currentSize = new TextEncoder().encode(content).length;
    const targetSize = this.settings.messagePadding.targetSize;
    
    if (currentSize >= targetSize) {
      return content; // Already at or above target size
    }

    const paddingNeeded = targetSize - currentSize;
    
    if (this.settings.messagePadding.randomPadding) {
      // Add random padding
      const randomChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
      let padding = '';
      for (let i = 0; i < paddingNeeded; i++) {
        padding += randomChars.charAt(Math.floor(Math.random() * randomChars.length));
      }
      return content + '\n__PADDING__' + padding;
    } else {
      // Add null byte padding
      return content + '\n__PADDING__' + '\0'.repeat(paddingNeeded);
    }
  }

  /**
   * Remove padding from message content
   */
  private removePadding(content: string): string {
    const paddingIndex = content.indexOf('\n__PADDING__');
    if (paddingIndex !== -1) {
      return content.substring(0, paddingIndex);
    }
    return content;
  }

  /**
   * Obfuscate timestamp to prevent timing analysis
   */
  private obfuscateTimestamp(): number {
    // Round to nearest 5-minute interval to obscure exact timing
    const fiveMinutes = 5 * 60 * 1000;
    const now = Date.now();
    return Math.floor(now / fiveMinutes) * fiveMinutes;
  }

  /**
   * Calculate random routing delay
   */
  private calculateRoutingDelay(): number {
    const min = this.settings.routing.minDelay;
    const max = this.settings.routing.maxDelay;
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  /**
   * Add message to batch for delayed sending
   */
  private async addToBatch(message: ProcessedMessage): Promise<ProcessedMessage> {
    const batchId = generateId();
    message.isBatched = true;
    message.batchId = batchId;
    
    this.messageBatch.push(message);

    // Start batch timer if not already running
    if (!this.batchTimer && this.messageBatch.length === 1) {
      this.batchTimer = setTimeout(() => {
        this.flushMessageBatch();
      }, this.settings.trafficAnalysisProtection.batchDelay);
    }

    // Flush immediately if batch is full
    if (this.messageBatch.length >= this.settings.trafficAnalysisProtection.batchSize) {
      this.flushMessageBatch();
    }

    return message;
  }

  /**
   * Flush current message batch
   */
  private async flushMessageBatch(): Promise<void> {
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }

    if (this.messageBatch.length === 0) return;

    const batch = [...this.messageBatch];
    this.messageBatch = [];

    // Emit batch ready event
    this.emitBatchReady(batch);
  }

  /**
   * Generate dummy message for traffic analysis protection
   */
  private async generateDummyMessage(): Promise<ProcessedMessage> {
    const dummyContent = this.generateDummyContent();
    const dummyRecipient = 'dummy-recipient-' + generateId();
    
    return await this.processOutgoingMessage(
      dummyContent,
      dummyRecipient,
      'dummy',
      0 // Lowest priority
    );
  }

  /**
   * Generate realistic dummy content
   */
  private generateDummyContent(): string {
    const phrases = [
      'Hello there', 'How are you?', 'Thanks!', 'Got it', 
      'See you later', 'Have a great day', 'Looking forward to it',
      'That sounds good', 'Perfect timing', 'Let me check'
    ];
    
    const phrase = phrases[Math.floor(Math.random() * phrases.length)];
    return phrase;
  }

  /**
   * Start dummy message scheduler
   */
  private startDummyMessageScheduler(): void {
    if (!this.settings.trafficAnalysisProtection.enabled || 
        !this.settings.trafficAnalysisProtection.dummyMessages) {
      return;
    }

    const interval = this.settings.trafficAnalysisProtection.dummyMessageInterval;
    
    this.dummyMessageTimer = setInterval(async () => {
      // Add random jitter to interval
      const jitter = Math.random() * interval * 0.2; // ±20% jitter
      const nextInterval = interval + (Math.random() > 0.5 ? jitter : -jitter);
      
      const dummyMessage = await this.generateDummyMessage();
      this.emitDummyMessage(dummyMessage);
      
      // Reschedule with jitter
      if (this.dummyMessageTimer) {
        clearInterval(this.dummyMessageTimer);
        this.dummyMessageTimer = setTimeout(() => {
          this.startDummyMessageScheduler();
        }, nextInterval);
      }
    }, interval);
  }

  /**
   * Update privacy settings
   */
  updateSettings(newSettings: Partial<PrivacySettings>): void {
    this.settings = { ...this.settings, ...newSettings };
    this.saveSettings();
    
    // Restart schedulers if needed
    if (this.dummyMessageTimer) {
      clearInterval(this.dummyMessageTimer);
      this.dummyMessageTimer = null;
    }
    this.startDummyMessageScheduler();
  }

  /**
   * Get current privacy settings
   */
  getSettings(): PrivacySettings {
    return { ...this.settings };
  }

  /**
   * Load settings from storage
   */
  private loadSettings(): void {
    try {
      const stored = localStorage.getItem('privacy-settings');
      if (stored) {
        this.settings = { ...this.settings, ...JSON.parse(stored) };
      }
    } catch (error) {
      console.error('Failed to load privacy settings:', error);
    }
  }

  /**
   * Save settings to storage
   */
  private saveSettings(): void {
    try {
      localStorage.setItem('privacy-settings', JSON.stringify(this.settings));
    } catch (error) {
      console.error('Failed to save privacy settings:', error);
    }
  }

  /**
   * Get privacy statistics
   */
  getStatistics(): {
    messagesPadded: number;
    averagePaddingSize: number;
    batchesSent: number;
    dummyMessagesSent: number;
    averageBatchSize: number;
  } {
    // This would be tracked over time in a real implementation
    return {
      messagesPadded: 0,
      averagePaddingSize: 0,
      batchesSent: 0,
      dummyMessagesSent: 0,
      averageBatchSize: 0
    };
  }

  /**
   * Event emitters for integration with message system
   */
  private emitBatchReady(batch: ProcessedMessage[]): void {
    // Emit custom event that the offline message manager can listen to
    window.dispatchEvent(new CustomEvent('privacy-batch-ready', { 
      detail: { batch } 
    }));
  }

  private emitDummyMessage(message: ProcessedMessage): void {
    window.dispatchEvent(new CustomEvent('privacy-dummy-message', { 
      detail: { message } 
    }));
  }

  /**
   * Shutdown and cleanup
   */
  shutdown(): void {
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }
    if (this.dummyMessageTimer) {
      clearInterval(this.dummyMessageTimer);
      this.dummyMessageTimer = null;
    }
    
    // Flush any remaining batched messages
    if (this.messageBatch.length > 0) {
      this.flushMessageBatch();
    }
  }
}

export const privacyManager = new PrivacyManager();