import { encryptStringMessage, decryptStringMessage } from "@/lib/crypto/string-encryption";
import { generateId } from "@/lib/utils/id";

export interface FileChunk {
  index: number;
  data: ArrayBuffer;
  checksum: string;
  size: number;
}

export interface ChunkedFile {
  id: string;
  filename: string;
  size: number;
  mimeType: string;
  chunks: FileChunk[];
  totalChunks: number;
  chunkSize: number;
  checksum: string;
}

export interface EncryptedChunk {
  index: number;
  encryptedData: string; // Base64 encoded
  checksum: string;
  size: number;
}

class FileChunkingManager {
  private readonly DEFAULT_CHUNK_SIZE = 64 * 1024; // 64KB
  private readonly MAX_CHUNK_SIZE = 1024 * 1024; // 1MB
  
  /**
   * Split a file into encrypted chunks
   */
  async chunkFile(
    file: File, 
    encryptionKey: string, 
    chunkSize: number = this.DEFAULT_CHUNK_SIZE
  ): Promise<{
    metadata: Omit<ChunkedFile, 'chunks'>;
    encryptedChunks: EncryptedChunk[];
  }> {
    try {
      // Validate chunk size
      if (chunkSize > this.MAX_CHUNK_SIZE) {
        throw new Error(`Chunk size cannot exceed ${this.MAX_CHUNK_SIZE} bytes`);
      }

      const chunks: FileChunk[] = [];
      const encryptedChunks: EncryptedChunk[] = [];
      const totalChunks = Math.ceil(file.size / chunkSize);
      
      // Calculate file checksum
      const fileBuffer = await file.arrayBuffer();
      const fileChecksum = await this.calculateChecksum(fileBuffer);

      console.log(`Chunking file: ${file.name} (${file.size} bytes) into ${totalChunks} chunks`);

      // Process file in chunks
      for (let i = 0; i < totalChunks; i++) {
        const start = i * chunkSize;
        const end = Math.min(start + chunkSize, file.size);
        const chunkData = fileBuffer.slice(start, end);
        
        // Calculate chunk checksum
        const chunkChecksum = await this.calculateChecksum(chunkData);
        
        // Create chunk
        const chunk: FileChunk = {
          index: i,
          data: chunkData,
          checksum: chunkChecksum,
          size: chunkData.byteLength
        };
        
        chunks.push(chunk);

        // Encrypt chunk
        const chunkBase64 = this.arrayBufferToBase64(chunkData);
        const encryptedData = await encryptStringMessage(chunkBase64, encryptionKey);
        
        const encryptedChunk: EncryptedChunk = {
          index: i,
          encryptedData,
          checksum: chunkChecksum,
          size: chunkData.byteLength
        };
        
        encryptedChunks.push(encryptedChunk);
      }

      const metadata = {
        id: generateId(),
        filename: file.name,
        size: file.size,
        mimeType: file.type,
        totalChunks,
        chunkSize,
        checksum: fileChecksum
      };

      console.log(`File chunking completed: ${totalChunks} chunks created`);
      
      return { metadata, encryptedChunks };
    } catch (error) {
      console.error('Failed to chunk file:', error);
      throw error;
    }
  }

  /**
   * Reassemble chunks into original file
   */
  async reassembleFile(
    chunks: EncryptedChunk[],
    decryptionKey: string,
    expectedChecksum: string,
    mimeType: string
  ): Promise<Blob> {
    try {
      // Sort chunks by index
      const sortedChunks = chunks.sort((a, b) => a.index - b.index);
      
      console.log(`Reassembling file from ${sortedChunks.length} chunks`);

      const decryptedBuffers: ArrayBuffer[] = [];
      
      // Decrypt and validate each chunk
      for (const chunk of sortedChunks) {
        try {
          // Decrypt chunk data
          const decryptedBase64 = await decryptStringMessage(chunk.encryptedData, decryptionKey);
          const chunkData = this.base64ToArrayBuffer(decryptedBase64);
          
          // Verify chunk checksum
          const calculatedChecksum = await this.calculateChecksum(chunkData);
          if (calculatedChecksum !== chunk.checksum) {
            throw new Error(`Chunk ${chunk.index} checksum mismatch`);
          }
          
          decryptedBuffers.push(chunkData);
        } catch (error) {
          console.error(`Failed to process chunk ${chunk.index}:`, error);
          throw new Error(`Chunk ${chunk.index} is corrupted or invalid`);
        }
      }

      // Combine all chunks
      const totalSize = decryptedBuffers.reduce((sum, buffer) => sum + buffer.byteLength, 0);
      const combinedBuffer = new ArrayBuffer(totalSize);
      const combinedView = new Uint8Array(combinedBuffer);
      
      let offset = 0;
      for (const buffer of decryptedBuffers) {
        const view = new Uint8Array(buffer);
        combinedView.set(view, offset);
        offset += buffer.byteLength;
      }

      // Verify final file checksum
      const finalChecksum = await this.calculateChecksum(combinedBuffer);
      if (finalChecksum !== expectedChecksum) {
        throw new Error('File checksum verification failed - file may be corrupted');
      }

      console.log('File reassembly completed successfully');
      
      // Create blob with correct MIME type
      return new Blob([combinedBuffer], { type: mimeType });
    } catch (error) {
      console.error('Failed to reassemble file:', error);
      throw error;
    }
  }

  /**
   * Calculate SHA-256 checksum of data
   */
  private async calculateChecksum(data: ArrayBuffer): Promise<string> {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Convert ArrayBuffer to Base64
   */
  private arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  /**
   * Convert Base64 to ArrayBuffer
   */
  private base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  /**
   * Validate file for chunking
   */
  validateFile(file: File): { valid: boolean; error?: string } {
    // Check file size (max 5GB for now)
    const MAX_FILE_SIZE = 5 * 1024 * 1024 * 1024; // 5GB
    if (file.size > MAX_FILE_SIZE) {
      return { 
        valid: false, 
        error: `File too large. Maximum size is ${MAX_FILE_SIZE / (1024 * 1024 * 1024)}GB` 
      };
    }

    // Check for empty files
    if (file.size === 0) {
      return { valid: false, error: 'Cannot transfer empty files' };
    }

    return { valid: true };
  }

  /**
   * Get optimal chunk size based on file size
   */
  getOptimalChunkSize(fileSize: number): number {
    // Smaller files use smaller chunks, larger files use bigger chunks
    if (fileSize < 1024 * 1024) { // < 1MB
      return 32 * 1024; // 32KB
    } else if (fileSize < 10 * 1024 * 1024) { // < 10MB
      return 64 * 1024; // 64KB
    } else if (fileSize < 100 * 1024 * 1024) { // < 100MB
      return 128 * 1024; // 128KB
    } else {
      return 256 * 1024; // 256KB for large files
    }
  }

  /**
   * Estimate transfer time based on file size and connection speed
   */
  estimateTransferTime(fileSize: number, bytesPerSecond: number = 1024 * 1024): string {
    const seconds = fileSize / bytesPerSecond;
    
    if (seconds < 60) {
      return `${Math.ceil(seconds)}s`;
    } else if (seconds < 3600) {
      return `${Math.ceil(seconds / 60)}m`;
    } else {
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.ceil((seconds % 3600) / 60);
      return `${hours}h ${minutes}m`;
    }
  }
}

export const fileChunkingManager = new FileChunkingManager();