export interface RelayMessage {
  message_hash: string;
  sender_device_id: string;
  recipient_device_id: string;
  encrypted_content: string;
  content_type: string;
  content_size: number;
  expires_at: string;
  priority?: number;
  metadata?: any;
}

export interface RelayBlob {
  content_hash: string;
  content_type: string;
  content_size: number;
  encryption_key_hash: string;
  expires_at: string;
  metadata?: any;
}

export interface RelayStats {
  device_id: string;
  messages_sent: number;
  messages_received: number;
  bytes_sent: number;
  bytes_received: number;
  last_activity: string;
  created_at: string;
  updated_at: string;
}

export interface DeliveryConfirmation {
  message_id: string;
  recipient_device_id: string;
  confirmed_at: string;
  delivery_metadata?: any;
}

export interface RelayConfiguration {
  maxMessageSize: number;
  maxBlobSize: number;
  defaultTTLHours: number;
  maxRetryAttempts: number;
  pollingIntervalMs: number;
  batchSize: number;
}