import { FileTypeValidator } from './file-type-validator';

interface ChunkConfig {
  size: number;
  maxConcurrent: number;
  retryAttempts: number;
  retryDelay: number;
}

interface LargeFileChunk {
  index: number;
  start: number;
  end: number;
  size: number;
  data: ArrayBuffer;
  checksum: string;
  retryCount: number;
}

interface ProgressCallback {
  (progress: {
    percentage: number;
    chunksCompleted: number;
    totalChunks: number;
    bytesTransferred: number;
    totalBytes: number;
    speed: number; // bytes per second
    eta: number; // estimated time remaining in seconds
  }): void;
}

export class LargeFileHandler {
  private static readonly DEFAULT_CHUNK_CONFIG: ChunkConfig = {
    size: 1024 * 1024, // 1MB chunks
    maxConcurrent: 3,
    retryAttempts: 3,
    retryDelay: 1000
  };

  private static readonly LARGE_FILE_CONFIGS: Record<string, ChunkConfig> = {
    'video': {
      size: 2 * 1024 * 1024, // 2MB chunks for video
      maxConcurrent: 2,
      retryAttempts: 5,
      retryDelay: 2000
    },
    'audio': {
      size: 512 * 1024, // 512KB chunks for audio
      maxConcurrent: 4,
      retryAttempts: 3,
      retryDelay: 1000
    },
    'image': {
      size: 256 * 1024, // 256KB chunks for images
      maxConcurrent: 5,
      retryAttempts: 3,
      retryDelay: 500
    },
    'document': {
      size: 64 * 1024, // 64KB chunks for documents
      maxConcurrent: 8,
      retryAttempts: 3,
      retryDelay: 500
    }
  };

  static isLargeFile(file: File, threshold: number = 150 * 1024 * 1024): boolean {
    return file.size > threshold;
  }

  static getChunkConfig(file: File): ChunkConfig {
    const fileInfo = FileTypeValidator.getFileInfo(file);
    if (fileInfo && fileInfo.category in this.LARGE_FILE_CONFIGS) {
      return this.LARGE_FILE_CONFIGS[fileInfo.category];
    }
    return this.DEFAULT_CHUNK_CONFIG;
  }

  static async calculateChunks(file: File): Promise<{
    chunks: Omit<LargeFileChunk, 'data' | 'checksum' | 'retryCount'>[];
    totalChunks: number;
    config: ChunkConfig;
  }> {
    const config = this.getChunkConfig(file);
    const totalChunks = Math.ceil(file.size / config.size);
    const chunks: Omit<LargeFileChunk, 'data' | 'checksum' | 'retryCount'>[] = [];

    for (let i = 0; i < totalChunks; i++) {
      const start = i * config.size;
      const end = Math.min(start + config.size, file.size);
      
      chunks.push({
        index: i,
        start,
        end,
        size: end - start
      });
    }

    return { chunks, totalChunks, config };
  }

  static async readChunkData(file: File, chunk: Omit<LargeFileChunk, 'data' | 'checksum' | 'retryCount'>): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
      const blob = file.slice(chunk.start, chunk.end);
      const reader = new FileReader();
      
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(reader.result);
        } else {
          reject(new Error('Failed to read chunk as ArrayBuffer'));
        }
      };
      
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blob);
    });
  }

  static async calculateChecksum(data: ArrayBuffer): Promise<string> {
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  static async processChunk(
    file: File, 
    chunkInfo: Omit<LargeFileChunk, 'data' | 'checksum' | 'retryCount'>
  ): Promise<LargeFileChunk> {
    const data = await this.readChunkData(file, chunkInfo);
    const checksum = await this.calculateChecksum(data);
    
    return {
      ...chunkInfo,
      data,
      checksum,
      retryCount: 0
    };
  }

  static async processFile(
    file: File,
    onProgress?: ProgressCallback,
    onChunkComplete?: (chunk: LargeFileChunk) => Promise<void>
  ): Promise<LargeFileChunk[]> {
    if (!this.isLargeFile(file)) {
      throw new Error('File is not large enough to require chunked processing');
    }

    const { chunks: chunkInfos, config } = await this.calculateChunks(file);
    const processedChunks: LargeFileChunk[] = [];
    const startTime = Date.now();
    let bytesTransferred = 0;

    // Process chunks in batches with concurrency limit
    for (let i = 0; i < chunkInfos.length; i += config.maxConcurrent) {
      const batch = chunkInfos.slice(i, i + config.maxConcurrent);
      
      const batchPromises = batch.map(async (chunkInfo) => {
        let chunk: LargeFileChunk | null = null;
        let retryCount = 0;

        while (retryCount <= config.retryAttempts) {
          try {
            chunk = await this.processChunk(file, chunkInfo);
            
            if (onChunkComplete) {
              await onChunkComplete(chunk);
            }
            
            bytesTransferred += chunk.size;
            
            // Calculate progress metrics
            if (onProgress) {
              const elapsed = (Date.now() - startTime) / 1000;
              const speed = bytesTransferred / elapsed;
              const remaining = file.size - bytesTransferred;
              const eta = speed > 0 ? remaining / speed : 0;
              
              onProgress({
                percentage: (bytesTransferred / file.size) * 100,
                chunksCompleted: processedChunks.length + 1,
                totalChunks: chunkInfos.length,
                bytesTransferred,
                totalBytes: file.size,
                speed,
                eta
              });
            }
            
            break; // Success, exit retry loop
          } catch (error) {
            retryCount++;
            console.warn(`Chunk ${chunkInfo.index} failed (attempt ${retryCount}):`, error);
            
            if (retryCount > config.retryAttempts) {
              throw new Error(`Failed to process chunk ${chunkInfo.index} after ${config.retryAttempts} retries`);
            }
            
            // Wait before retrying
            await new Promise(resolve => setTimeout(resolve, config.retryDelay));
          }
        }

        return chunk!;
      });

      const batchResults = await Promise.all(batchPromises);
      processedChunks.push(...batchResults);
    }

    return processedChunks.sort((a, b) => a.index - b.index);
  }

  static async reassembleFile(chunks: LargeFileChunk[], originalFile: File): Promise<File> {
    // Sort chunks by index to ensure correct order
    const sortedChunks = chunks.sort((a, b) => a.index - b.index);
    
    // Verify all chunks are present
    for (let i = 0; i < sortedChunks.length; i++) {
      if (sortedChunks[i].index !== i) {
        throw new Error(`Missing chunk at index ${i}`);
      }
    }

    // Combine all chunk data
    const totalSize = sortedChunks.reduce((sum, chunk) => sum + chunk.size, 0);
    const combinedBuffer = new ArrayBuffer(totalSize);
    const combinedView = new Uint8Array(combinedBuffer);
    
    let offset = 0;
    for (const chunk of sortedChunks) {
      const chunkView = new Uint8Array(chunk.data);
      combinedView.set(chunkView, offset);
      offset += chunk.size;
    }

    // Create new file with reassembled data
    return new File([combinedBuffer], originalFile.name, {
      type: originalFile.type,
      lastModified: originalFile.lastModified
    });
  }

  static async verifyFileIntegrity(originalFile: File, reassembledFile: File): Promise<boolean> {
    if (originalFile.size !== reassembledFile.size) {
      return false;
    }

    // Calculate checksums for both files
    const [originalHash, reassembledHash] = await Promise.all([
      this.calculateFileChecksum(originalFile),
      this.calculateFileChecksum(reassembledFile)
    ]);

    return originalHash === reassembledHash;
  }

  private static async calculateFileChecksum(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      
      reader.onload = async () => {
        try {
          const buffer = reader.result as ArrayBuffer;
          const checksum = await this.calculateChecksum(buffer);
          resolve(checksum);
        } catch (error) {
          reject(error);
        }
      };
      
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(file);
    });
  }

  static formatTransferSpeed(bytesPerSecond: number): string {
    const units = ['B/s', 'KB/s', 'MB/s', 'GB/s'];
    let value = bytesPerSecond;
    let unitIndex = 0;
    
    while (value >= 1024 && unitIndex < units.length - 1) {
      value /= 1024;
      unitIndex++;
    }
    
    return `${value.toFixed(1)} ${units[unitIndex]}`;
  }

  static formatETA(seconds: number): string {
    if (seconds < 60) {
      return `${Math.round(seconds)}s`;
    } else if (seconds < 3600) {
      const minutes = Math.floor(seconds / 60);
      const remainingSeconds = Math.round(seconds % 60);
      return `${minutes}m ${remainingSeconds}s`;
    } else {
      const hours = Math.floor(seconds / 3600);
      const minutes = Math.floor((seconds % 3600) / 60);
      return `${hours}h ${minutes}m`;
    }
  }
}