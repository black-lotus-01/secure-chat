import { supabase } from "@/integrations/supabase/client";
import { identityManager } from "@/lib/identity/identity-manager";
import { fileChunkingManager, type EncryptedChunk } from "./file-chunking";
import { thumbnailGenerator } from "./thumbnail-generator";
import { connectionManager } from "@/lib/p2p/connection-manager";
import { encryptStringMessage, decryptStringMessage } from "@/lib/crypto/string-encryption";
import { deriveKey } from "@/lib/crypto/encryption";
import { generateId } from "@/lib/utils/id";

export type TransferStatus = 'pending' | 'transferring' | 'completed' | 'failed' | 'paused' | 'cancelled';

export interface FileTransfer {
  id: string;
  transferId: string;
  senderDeviceId: string;
  receiverDeviceId: string;
  filename: string;
  fileSize: number;
  mimeType: string;
  totalChunks: number;
  chunkSize: number;
  checksum: string;
  encryptionKey: string;
  manifestData: any;
  thumbnailData?: string;
  transferStatus: TransferStatus;
  progressPercentage: number;
  /**
   * Number of chunks successfully transferred.  This value is
   * maintained locally on the sender and receiver side to allow
   * resumable transfers and real‑time progress reporting without
   * relying on a database function.  When a transfer is first
   * created this value will be zero, and it is incremented after
   * each chunk is sent (or received) successfully.
   */
  completedChunks: number;
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
  errorMessage?: string;
}

export interface TransferProgress {
  transferId: string;
  completedChunks: number;
  totalChunks: number;
  percentage: number;
  bytesTransferred: number;
  totalBytes: number;
  estimatedTimeRemaining?: string;
}

export interface TransferManifest {
  transferId: string;
  filename: string;
  fileSize: number;
  mimeType: string;
  checksum: string;
  totalChunks: number;
  chunkSize: number;
  thumbnailData?: string;
  senderDeviceId: string;
  timestamp: number;
}

class FileTransferManager {
  private activeTransfers: Map<string, FileTransfer> = new Map();
  private transferCallbacks: Map<string, {
    onProgress?: (progress: TransferProgress) => void;
    onComplete?: (blob: Blob) => void;
    onError?: (error: Error) => void;
  }> = new Map();

  /**
   * Initialize file transfer - sender side
   */
  async initiateTransfer(
    file: File,
    receiverDeviceId: string,
    onProgress?: (progress: TransferProgress) => void
  ): Promise<string> {
    try {
      const identity = identityManager.getCurrentIdentity();
      if (!identity) {
        throw new Error('No identity available for file transfer');
      }

      // Validate file
      const validation = fileChunkingManager.validateFile(file);
      if (!validation.valid) {
        throw new Error(validation.error);
      }

      console.log(`Initiating file transfer: ${file.name} (${file.size} bytes)`);

      // Generate transfer ID and encryption key
      const transferId = generateId();
      const encryptionKey = generateId(); // Use as symmetric key

      // Generate thumbnail if applicable
      let thumbnailData: string | undefined;
      try {
        if (thumbnailGenerator.canGenerateThumbnail(file.type)) {
          const thumbnail = await thumbnailGenerator.generateThumbnail(file);
          thumbnailData = thumbnail.dataUrl;
        }
      } catch (error) {
        console.warn('Failed to generate thumbnail:', error);
      }

      // Chunk and encrypt file
      const optimalChunkSize = fileChunkingManager.getOptimalChunkSize(file.size);
      const { metadata, encryptedChunks } = await fileChunkingManager.chunkFile(
        file,
        encryptionKey,
        optimalChunkSize
      );

      // Create manifest
      const manifest: TransferManifest = {
        transferId,
        filename: file.name,
        fileSize: file.size,
        mimeType: file.type,
        checksum: metadata.checksum,
        totalChunks: metadata.totalChunks,
        chunkSize: metadata.chunkSize,
        thumbnailData,
        senderDeviceId: identity.id,
        timestamp: Date.now()
      };

      // Encrypt manifest and key for receiver
      const receiverSharedSecret = await identityManager.generateSharedSecret(receiverDeviceId);
      if (!receiverSharedSecret) {
        throw new Error('Cannot establish shared secret with receiver');
      }

      const encryptedManifest = await encryptStringMessage(JSON.stringify(manifest), receiverSharedSecret);
      const encryptedKey = await encryptStringMessage(encryptionKey, receiverSharedSecret);

      // Store transfer in database
      const { data: transferRecord, error } = await supabase
        .from('file_transfers')
        .insert({
          transfer_id: transferId,
          sender_device_id: identity.id,
          receiver_device_id: receiverDeviceId,
          filename: file.name,
          file_size: file.size,
          mime_type: file.type,
          total_chunks: metadata.totalChunks,
          chunk_size: metadata.chunkSize,
          checksum: metadata.checksum,
          encryption_key: encryptedKey,
          manifest_data: encryptedManifest,
          thumbnail_data: thumbnailData,
          transfer_status: 'pending'
        })
        .select()
        .single();

      if (error) throw error;

      // Store chunks in database
      const chunkInserts = encryptedChunks.map(chunk => ({
        transfer_id: transferId,
        chunk_index: chunk.index,
        chunk_size: chunk.size,
        chunk_checksum: chunk.checksum,
        encrypted_data: chunk.encryptedData,
        chunk_status: 'pending' as const
      }));

      const { error: chunksError } = await supabase
        .from('file_chunks')
        .insert(chunkInserts);

      if (chunksError) throw chunksError;

      // Create local transfer object
      const transfer: FileTransfer = {
        id: transferRecord.id,
        transferId,
        senderDeviceId: identity.id,
        receiverDeviceId,
        filename: file.name,
        fileSize: file.size,
        mimeType: file.type,
        totalChunks: metadata.totalChunks,
        chunkSize: metadata.chunkSize,
        checksum: metadata.checksum,
        encryptionKey,
        manifestData: manifest,
        thumbnailData,
        transferStatus: 'pending',
        progressPercentage: 0,
        completedChunks: 0,
        createdAt: new Date(transferRecord.created_at),
        updatedAt: new Date(transferRecord.updated_at)
      };

      this.activeTransfers.set(transferId, transfer);

      if (onProgress) {
        this.transferCallbacks.set(transferId, { onProgress });
      }

      // Send manifest to receiver via P2P
      await this.sendTransferManifest(receiverDeviceId, manifest);

      // Start transfer
      await this.startChunkTransfer(transferId);

      console.log(`File transfer initiated: ${transferId}`);
      return transferId;
    } catch (error) {
      console.error('Failed to initiate file transfer:', error);
      throw error;
    }
  }

  /**
   * Accept incoming transfer - receiver side
   */
  async acceptTransfer(
    transferId: string,
    onProgress?: (progress: TransferProgress) => void,
    onComplete?: (blob: Blob) => void
  ): Promise<void> {
    try {
      const identity = identityManager.getCurrentIdentity();
      if (!identity) {
        throw new Error('No identity available');
      }

      // Get transfer from database
      const { data: transferRecord, error } = await supabase
        .from('file_transfers')
        .select('*')
        .eq('transfer_id', transferId)
        .eq('receiver_device_id', identity.id)
        .single();

      if (error) throw error;

      // Decrypt manifest and encryption key
      const senderSharedSecret = await identityManager.generateSharedSecret(transferRecord.sender_device_id);
      if (!senderSharedSecret) {
        throw new Error('Cannot establish shared secret with sender');
      }

      const manifestJson = await decryptStringMessage(transferRecord.manifest_data as string, senderSharedSecret);
      const manifest: TransferManifest = JSON.parse(manifestJson);
      
      // Derive encryption key from shared secret instead of storing it
      // Convert base64 shared secret to Uint8Array
      const sharedSecretBytes = Uint8Array.from(atob(senderSharedSecret), c => c.charCodeAt(0));
      const encryptionKeyBytes = deriveKey(
        sharedSecretBytes,
        new TextEncoder().encode(transferId),
        'file-encryption',
        32
      );
      // Convert to base64 string for compatibility
      const encryptionKey = btoa(String.fromCharCode(...encryptionKeyBytes));

      // Create local transfer object
      const transfer: FileTransfer = {
        id: transferRecord.id,
        transferId,
        senderDeviceId: transferRecord.sender_device_id,
        receiverDeviceId: identity.id,
        filename: transferRecord.filename,
        fileSize: transferRecord.file_size,
        mimeType: transferRecord.mime_type,
        totalChunks: transferRecord.total_chunks,
        chunkSize: transferRecord.chunk_size,
        checksum: transferRecord.checksum,
        encryptionKey,
        manifestData: manifest,
        thumbnailData: transferRecord.thumbnail_data,
        transferStatus: transferRecord.transfer_status as TransferStatus,
        progressPercentage: transferRecord.progress_percentage,
        // When accepting a transfer on the receiver side, the number of
        // completed chunks will initially be zero.  It will be
        // incremented as chunks are received and validated.
        completedChunks: 0,
        createdAt: new Date(transferRecord.created_at),
        updatedAt: new Date(transferRecord.updated_at)
      };

      this.activeTransfers.set(transferId, transfer);

      if (onProgress || onComplete) {
        this.transferCallbacks.set(transferId, { onProgress, onComplete });
      }

      // Fetch completed chunk count to support resuming and accurate progress reporting
      try {
        const { data: completedRows, error: completedErr } = await supabase
          .from('file_chunks')
          .select('chunk_index')
          .eq('transfer_id', transferId)
          .eq('chunk_status', 'completed');
        if (completedErr) throw completedErr;
        transfer.completedChunks = completedRows ? completedRows.length : 0;
        // Update local progress percentage based on completed chunks
        transfer.progressPercentage = transfer.totalChunks > 0 ? (transfer.completedChunks / transfer.totalChunks) * 100 : 0;
      } catch (err) {
        console.error('Failed to load completed chunk count:', err);
      }

      // Update status to transferring
      await supabase
        .from('file_transfers')
        .update({ transfer_status: 'transferring' })
        .eq('transfer_id', transferId);

      console.log(`Transfer accepted: ${transferId}`);
    } catch (error) {
      console.error('Failed to accept transfer:', error);
      throw error;
    }
  }

  /**
   * Pause a transfer
   */
  async pauseTransfer(transferId: string): Promise<void> {
    try {
      await supabase
        .from('file_transfers')
        .update({ transfer_status: 'paused' })
        .eq('transfer_id', transferId);

      const transfer = this.activeTransfers.get(transferId);
      if (transfer) {
        transfer.transferStatus = 'paused';
      }

      console.log(`Transfer paused: ${transferId}`);
    } catch (error) {
      console.error('Failed to pause transfer:', error);
      throw error;
    }
  }

  /**
   * Resume a paused transfer
   */
  async resumeTransfer(transferId: string): Promise<void> {
    try {
      await supabase
        .from('file_transfers')
        .update({ transfer_status: 'transferring' })
        .eq('transfer_id', transferId);

      const transfer = this.activeTransfers.get(transferId);
      if (transfer) {
        transfer.transferStatus = 'transferring';
        await this.startChunkTransfer(transferId);
      }

      console.log(`Transfer resumed: ${transferId}`);
    } catch (error) {
      console.error('Failed to resume transfer:', error);
      throw error;
    }
  }

  /**
   * Cancel a transfer
   */
  async cancelTransfer(transferId: string): Promise<void> {
    try {
      await supabase
        .from('file_transfers')
        .update({ transfer_status: 'cancelled' })
        .eq('transfer_id', transferId);

      this.activeTransfers.delete(transferId);
      this.transferCallbacks.delete(transferId);

      console.log(`Transfer cancelled: ${transferId}`);
    } catch (error) {
      console.error('Failed to cancel transfer:', error);
      throw error;
    }
  }

  /**
   * Get active transfers for current device
   */
  async getActiveTransfers(): Promise<FileTransfer[]> {
    try {
      const identity = identityManager.getCurrentIdentity();
      if (!identity) return [];

      const { data, error } = await supabase
        .from('file_transfers')
        .select('*')
        .or(`sender_device_id.eq.${identity.id},receiver_device_id.eq.${identity.id}`)
        .in('transfer_status', ['pending', 'transferring', 'paused'])
        .order('created_at', { ascending: false });

      if (error) throw error;

      return data.map(record => ({
        id: record.id,
        transferId: record.transfer_id,
        senderDeviceId: record.sender_device_id,
        receiverDeviceId: record.receiver_device_id,
        filename: record.filename,
        fileSize: record.file_size,
        mimeType: record.mime_type,
        totalChunks: record.total_chunks,
        chunkSize: record.chunk_size,
        checksum: record.checksum,
        encryptionKey: '', // Not included in response for security
        manifestData: record.manifest_data,
        thumbnailData: record.thumbnail_data,
        transferStatus: record.transfer_status as TransferStatus,
        progressPercentage: record.progress_percentage,
        createdAt: new Date(record.created_at),
        updatedAt: new Date(record.updated_at),
        completedAt: record.completed_at ? new Date(record.completed_at) : undefined,
        errorMessage: record.error_message
      }));
    } catch (error) {
      console.error('Failed to get active transfers:', error);
      return [];
    }
  }

  /**
   * Send transfer manifest via P2P
   */
  private async sendTransferManifest(receiverDeviceId: string, manifest: TransferManifest): Promise<void> {
    try {
      await connectionManager.sendMessage(receiverDeviceId, {
        type: 'file_transfer_manifest',
        manifest
      });
    } catch (error) {
      console.error('Failed to send transfer manifest:', error);
      // Could fallback to database-based signaling
    }
  }

  /**
   * Start chunk transfer process
   */
  private async startChunkTransfer(transferId: string): Promise<void> {
    try {
      const transfer = this.activeTransfers.get(transferId);
      if (!transfer) return;

      // Update status
      await supabase
        .from('file_transfers')
        .update({ transfer_status: 'transferring' })
        .eq('transfer_id', transferId);

      // Get pending chunks
      const { data: chunks, error } = await supabase
        .from('file_chunks')
        .select('*')
        .eq('transfer_id', transferId)
        .eq('chunk_status', 'pending')
        .order('chunk_index');

      if (error) throw error;

      // Determine how many chunks are already completed (useful for resuming paused transfers)
      try {
        const { data: completedRows, error: completedErr } = await supabase
          .from('file_chunks')
          .select('chunk_index')
          .eq('transfer_id', transferId)
          .eq('chunk_status', 'completed');
        if (completedErr) throw completedErr;
        transfer.completedChunks = completedRows ? completedRows.length : 0;
      } catch (err) {
        console.error('Failed to fetch completed chunk count:', err);
      }

      // Send chunks via P2P connection
      for (const chunk of chunks) {
        // Respect paused or cancelled states
        if (transfer.transferStatus === 'paused' || transfer.transferStatus === 'cancelled') {
          break;
        }

        // Send the chunk over the P2P data channel
        await this.sendChunk(transferId, chunk);

        // Mark chunk as completed in the database
        await this.updateChunkStatus(transferId, chunk.chunk_index, 'completed');

        // Increment local completed chunk counter
        transfer.completedChunks = (transfer.completedChunks || 0) + 1;

        // Update progress after sending this chunk
        await this.updateTransferProgress(transferId);
      }

      // Check if transfer is complete
      await this.checkTransferCompletion(transferId);
    } catch (error) {
      console.error('Failed to start chunk transfer:', error);
      await this.markTransferFailed(transferId, error.message);
    }
  }

  /**
   * Send individual chunk
   */
  private async sendChunk(transferId: string, chunk: any): Promise<void> {
    const transfer = this.activeTransfers.get(transferId);
    if (!transfer) return;

    await connectionManager.sendMessage(transfer.receiverDeviceId, {
      type: 'file_chunk',
      transferId,
      chunkIndex: chunk.chunk_index,
      encryptedData: chunk.encrypted_data,
      checksum: chunk.chunk_checksum
    });
  }

  /**
   * Update chunk status
   */
  private async updateChunkStatus(transferId: string, chunkIndex: number, status: string): Promise<void> {
    await supabase
      .from('file_chunks')
      .update({ chunk_status: status })
      .eq('transfer_id', transferId)
      .eq('chunk_index', chunkIndex);
  }

  /**
   * Update transfer progress
   */
  private async updateTransferProgress(transferId: string): Promise<void> {
    try {
      const transfer = this.activeTransfers.get(transferId);
      if (!transfer) return;

      // Compute progress locally based on completed chunks
      const completedChunks = transfer.completedChunks;
      const totalChunks = transfer.totalChunks;
      const percentage = totalChunks > 0 ? (completedChunks / totalChunks) * 100 : 0;

      // Update progress percentage in memory and database
      transfer.progressPercentage = percentage;

      // Persist progress percentage for persistence/resume across sessions
      await supabase
        .from('file_transfers')
        .update({ progress_percentage: percentage })
        .eq('transfer_id', transferId);

      // Invoke progress callback if provided
      const callbacks = this.transferCallbacks.get(transferId);
      if (callbacks?.onProgress) {
        const bytesTransferred = Math.floor((completedChunks / totalChunks) * transfer.fileSize);

        // Estimate remaining time based on average chunk duration (rough estimate)
        // We can't measure actual network speed here, so this is a naive estimate
        const averageChunkTimeMs = 0; // Placeholder for potential future enhancements
        const remainingChunks = totalChunks - completedChunks;
        const estimatedTimeRemaining = undefined;
        const progressData: TransferProgress = {
          transferId,
          completedChunks,
          totalChunks,
          percentage,
          bytesTransferred,
          totalBytes: transfer.fileSize,
          estimatedTimeRemaining
        };
        callbacks.onProgress(progressData);
      }
    } catch (error) {
      console.error('Failed to update transfer progress:', error);
    }
  }

  /**
   * Check if transfer is complete and reassemble file
   */
  private async checkTransferCompletion(transferId: string): Promise<void> {
    try {
      const transfer = this.activeTransfers.get(transferId);
      if (!transfer) return;

      // Get all chunks
      const { data: chunks, error } = await supabase
        .from('file_chunks')
        .select('*')
        .eq('transfer_id', transferId)
        .eq('chunk_status', 'completed')
        .order('chunk_index');

      if (error) throw error;

      if (chunks.length === transfer.totalChunks) {
        // All chunks received, reassemble file
        const encryptedChunks = chunks.map(chunk => ({
          index: chunk.chunk_index,
          encryptedData: chunk.encrypted_data,
          checksum: chunk.chunk_checksum,
          size: chunk.chunk_size
        }));

        const reassembledFile = await fileChunkingManager.reassembleFile(
          encryptedChunks,
          transfer.encryptionKey,
          transfer.checksum,
          transfer.mimeType
        );

        // Mark transfer as completed
        await supabase
          .from('file_transfers')
          .update({ 
            transfer_status: 'completed',
            completed_at: new Date().toISOString()
          })
          .eq('transfer_id', transferId);

        // Notify completion
        const callbacks = this.transferCallbacks.get(transferId);
        if (callbacks?.onComplete) {
          callbacks.onComplete(reassembledFile);
        }

        console.log(`Transfer completed: ${transferId}`);
        this.activeTransfers.delete(transferId);
        this.transferCallbacks.delete(transferId);
      }
    } catch (error) {
      console.error('Failed to check transfer completion:', error);
      await this.markTransferFailed(transferId, error.message);
    }
  }

  /**
   * Mark transfer as failed
   */
  private async markTransferFailed(transferId: string, errorMessage: string): Promise<void> {
    try {
      await supabase
        .from('file_transfers')
        .update({ 
          transfer_status: 'failed',
          error_message: errorMessage
        })
        .eq('transfer_id', transferId);

      const callbacks = this.transferCallbacks.get(transferId);
      if (callbacks?.onError) {
        callbacks.onError(new Error(errorMessage));
      }

      this.activeTransfers.delete(transferId);
      this.transferCallbacks.delete(transferId);
    } catch (error) {
      console.error('Failed to mark transfer as failed:', error);
    }
  }

  /**
   * Handle an incoming file transfer manifest sent over a P2P data channel.
   *
   * The manifest contains metadata about the file and indicates that
   * the sender has initiated a transfer. When a manifest is received,
   * this method stores the manifest in the database (if it doesn’t
   * already exist) and prepares the receiver to accept or resume the
   * transfer.  If the transfer is new, it calls {@link acceptTransfer}
   * automatically to set up local state, but the UI can still prompt
   * the user to accept or reject the transfer via the returned
   * transferId.
   *
   * @param deviceId The sender’s device ID
   * @param manifest The transfer manifest
   */
  async handleIncomingManifest(deviceId: string, manifest: TransferManifest): Promise<void> {
    try {
      const identity = identityManager.getCurrentIdentity();
      if (!identity) return;

      // Check if the transfer record already exists
      const { data: existing, error } = await supabase
        .from('file_transfers')
        .select('*')
        .eq('transfer_id', manifest.transferId)
        .single();

      if (error && error.code !== 'PGRST116') {
        // Unexpected error
        throw error;
      }

      if (!existing) {
        // Insert transfer record for the receiver.  Use the encrypted
        // manifest data as provided by the sender so the receiver can
        // decrypt it using the shared secret.
        const receiverSharedSecret = await identityManager.generateSharedSecret(deviceId);
        if (!receiverSharedSecret) {
          throw new Error('Cannot establish shared secret with sender');
        }
        // Encrypt manifest and generate placeholder encryption key (will be derived later)
        const encryptedManifest = await encryptStringMessage(JSON.stringify(manifest), receiverSharedSecret);

        await supabase.from('file_transfers').insert({
          transfer_id: manifest.transferId,
          sender_device_id: deviceId,
          receiver_device_id: identity.id,
          filename: manifest.filename,
          file_size: manifest.fileSize,
          mime_type: manifest.mimeType,
          total_chunks: manifest.totalChunks,
          chunk_size: manifest.chunkSize,
          checksum: manifest.checksum,
          encryption_key: null,
          manifest_data: encryptedManifest,
          thumbnail_data: manifest.thumbnailData,
          transfer_status: 'pending'
        });
      }

      // Automatically accept the transfer so it appears in the UI and can resume
      await this.acceptTransfer(manifest.transferId);
    } catch (err) {
      console.error('Failed to handle incoming manifest:', err);
    }
  }

  /**
   * Handle an incoming file chunk sent over a P2P data channel.
   *
   * This method updates the corresponding record in the file_chunks
   * table, marks it as completed and updates progress. When all
   * chunks have been received, it automatically reassembles the file
   * and triggers the completion callback registered by the UI.
   *
   * @param message An object containing transferId, chunkIndex, encryptedData and checksum
   */
  async handleIncomingChunk(message: { transferId: string; chunkIndex: number; encryptedData: string; checksum: string }): Promise<void> {
    const { transferId, chunkIndex, encryptedData, checksum } = message;
    try {
      const transfer = this.activeTransfers.get(transferId);
      if (!transfer) {
        console.warn(`Received chunk for unknown transfer ${transferId}`);
        return;
      }

      // Upsert the chunk into the file_chunks table: update encrypted data and checksum
      // We use upsert to handle the case where the sender created the row ahead of time.
      const { error: chunkError } = await supabase
        .from('file_chunks')
        .upsert({
          transfer_id: transferId,
          chunk_index: chunkIndex,
          encrypted_data: encryptedData,
          // Update checksum when the row is first created; if it already exists the value will be unchanged
          chunk_checksum: checksum,
          chunk_status: 'completed'
        }, { onConflict: 'transfer_id, chunk_index' });

      if (chunkError) throw chunkError;

      // Increment completed chunk counter
      transfer.completedChunks = (transfer.completedChunks || 0) + 1;

      // Update progress
      await this.updateTransferProgress(transferId);

      // Check if transfer is complete
      await this.checkTransferCompletion(transferId);
    } catch (err) {
      console.error('Failed to handle incoming chunk:', err);
      await this.markTransferFailed(transferId, (err as Error).message);
    }
  }
}

export const fileTransferManager = new FileTransferManager();