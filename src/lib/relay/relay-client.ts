import { RelayMessage } from './types';

export class RelayClient {
  private baseUrl: string;
  private deviceId: string;

  constructor(deviceId: string, baseUrl?: string) {
    this.deviceId = deviceId;
    // Default to Supabase function endpoint over HTTPS. The relay must be
    // accessed via HTTPS to ensure TLS 1.2+ negotiation as required by
    // the security audit checklist. If a custom baseUrl is provided, we
    // validate that it uses https://, otherwise we throw an error. Browsers
    // automatically negotiate the highest TLS version supported (1.2 or
    // 1.3). We rely on the remote server to enforce a minimum TLS version.
    const url = baseUrl || `https://ifdldioalyajfkajjuzq.supabase.co/functions/v1`;
    // Determine if the provided URL is using HTTPS and whether the app is running
    // in development mode. In dev (vite `import.meta.env.DEV`), we allow http://
    // endpoints to support local Supabase instances. In production, enforce HTTPS
    // to ensure TLS 1.2+ as mandated by the security audit checklist. Vite injects
    // the `import.meta.env.DEV` flag at build time.
    const isHttps = /^https:\/\//i.test(url);
    const isDev = typeof import.meta !== 'undefined' && (import.meta as any).env?.DEV;
    if (!isHttps && !isDev) {
      throw new Error('RelayClient requires a secure HTTPS baseUrl to enforce TLS 1.2+ in production. In development, http:// is allowed for local testing.');
    }
    this.baseUrl = url.replace(/\/$/, '');
  }

  /**
   * Store a message for offline delivery
   */
  async storeMessage(
    recipientDeviceId: string,
    encryptedContent: string,
    contentType: string = 'message',
    expiresInHours: number = 168, // 7 days default
    priority: number = 1,
    metadata?: any
  ): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      const messageHash = await this.generateContentHash(encryptedContent);
      const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000).toISOString();

      const message: RelayMessage = {
        message_hash: messageHash,
        sender_device_id: this.deviceId,
        recipient_device_id: recipientDeviceId,
        encrypted_content: encryptedContent,
        content_type: contentType,
        content_size: new TextEncoder().encode(encryptedContent).length,
        expires_at: expiresAt,
        priority,
        metadata
      };

      const response = await fetch(`${this.baseUrl}/relay-api/store-message`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(message)
      });

      const result = await response.json();

      if (!response.ok) {
        return { success: false, error: result.error || 'Failed to store message' };
      }

      return { success: true, messageId: result.message_id };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Retrieve pending messages for this device
   */
  async getMessages(limit: number = 50): Promise<{ 
    success: boolean; 
    messages?: any[]; 
    count?: number; 
    hasMore?: boolean; 
    error?: string 
  }> {
    try {
      const url = new URL(`${this.baseUrl}/relay-api/get-messages`);
      url.searchParams.set('device_id', this.deviceId);
      url.searchParams.set('limit', limit.toString());

      const response = await fetch(url.toString());
      const result = await response.json();

      if (!response.ok) {
        return { success: false, error: result.error || 'Failed to get messages' };
      }

      return { 
        success: true, 
        messages: result.messages, 
        count: result.count,
        hasMore: result.has_more
      };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Confirm message delivery
   */
  async confirmDelivery(
    messageId: string, 
    metadata?: any
  ): Promise<{ success: boolean; error?: string }> {
    try {
      const response = await fetch(`${this.baseUrl}/relay-api/confirm-delivery`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message_id: messageId,
          device_id: this.deviceId,
          metadata
        })
      });

      const result = await response.json();

      if (!response.ok) {
        return { success: false, error: result.error || 'Failed to confirm delivery' };
      }

      return { success: true };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Store blob data
   */
  async storeBlob(
    blobData: string, // base64 encoded
    contentType: string,
    encryptionKeyHash: string,
    expiresInHours: number = 168, // 7 days default
    metadata?: any
  ): Promise<{ success: boolean; blobId?: string; contentHash?: string; error?: string }> {
    try {
      const contentHash = await this.generateContentHash(blobData);
      const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000).toISOString();

      // First store blob data
      const uploadResponse = await fetch(`${this.baseUrl}/blob-storage/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content_hash: contentHash,
          blob_data: blobData,
          content_type: contentType,
          encryption_key_hash: encryptionKeyHash,
          expires_at: expiresAt,
          metadata
        })
      });

      const uploadResult = await uploadResponse.json();

      if (!uploadResponse.ok) {
        return { success: false, error: uploadResult.error || 'Failed to store blob' };
      }

      return { 
        success: true, 
        blobId: uploadResult.blob_id,
        contentHash: contentHash
      };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Retrieve blob data
   */
  async getBlob(contentHash: string): Promise<{ 
    success: boolean; 
    blobData?: string; 
    contentType?: string; 
    metadata?: any; 
    error?: string 
  }> {
    try {
      const url = new URL(`${this.baseUrl}/blob-storage/download`);
      url.searchParams.set('content_hash', contentHash);

      const response = await fetch(url.toString());
      const result = await response.json();

      if (!response.ok) {
        return { success: false, error: result.error || 'Failed to get blob' };
      }

      return { 
        success: true, 
        blobData: result.blob_data,
        contentType: result.content_type,
        metadata: result.metadata
      };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Get relay statistics for this device
   */
  async getStats(): Promise<{ 
    success: boolean; 
    stats?: any; 
    error?: string 
  }> {
    try {
      const url = new URL(`${this.baseUrl}/relay-api/stats`);
      url.searchParams.set('device_id', this.deviceId);

      const response = await fetch(url.toString());
      const result = await response.json();

      if (!response.ok) {
        return { success: false, error: result.error || 'Failed to get stats' };
      }

      return { success: true, stats: result.stats };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Ping the relay service to check if it's online
   */
  async ping(): Promise<{ success: boolean; latency?: number; error?: string }> {
    try {
      const startTime = Date.now();
      
      const response = await fetch(`${this.baseUrl}/relay-api/health`);
      
      const latency = Date.now() - startTime;
      const result = await response.json();

      if (!response.ok) {
        return { success: false, error: result.error || 'Ping failed' };
      }

      return { success: true, latency };
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Generate content hash using Web Crypto API
   */
  private async generateContentHash(content: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(content);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Poll for new messages at regular intervals
   */
  startPolling(
    intervalMs: number = 30000, // 30 seconds default
    onMessages?: (messages: any[]) => void,
    onError?: (error: string) => void
  ): () => void {
    const pollInterval = setInterval(async () => {
      const result = await this.getMessages();
      
      if (result.success && result.messages && result.messages.length > 0) {
        onMessages?.(result.messages);
      } else if (!result.success && result.error) {
        onError?.(result.error);
      }
    }, intervalMs);

    return () => clearInterval(pollInterval);
  }
}