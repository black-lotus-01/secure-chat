/**
 * Memory management utilities for optimizing resource usage
 */

export interface MemoryConfig {
  maxCacheSize: number; // bytes
  maxMessageHistory: number; // number of messages
  maxBlobCache: number; // number of cached blobs
  cleanupInterval: number; // ms
}

export class MemoryManager {
  private config: MemoryConfig;
  private cacheSize = 0;
  private messageCount = 0;
  private blobCache = new Map<string, { data: any; size: number; lastAccessed: number }>();
  private cleanupTimer: number | null = null;

  constructor(config: Partial<MemoryConfig> = {}) {
    this.config = {
      maxCacheSize: config.maxCacheSize || 50 * 1024 * 1024, // 50MB
      maxMessageHistory: config.maxMessageHistory || 500,
      maxBlobCache: config.maxBlobCache || 20,
      cleanupInterval: config.cleanupInterval || 60000, // 1 minute
    };

    this.startCleanupTimer();
  }

  /**
   * Cache a blob with size tracking
   */
  cacheBlob(key: string, data: any): boolean {
    const size = this.estimateSize(data);
    
    if (this.cacheSize + size > this.config.maxCacheSize) {
      this.evictLRU();
    }

    if (this.blobCache.size >= this.config.maxBlobCache) {
      this.evictLRU();
    }

    this.blobCache.set(key, { data, size, lastAccessed: Date.now() });
    this.cacheSize += size;
    
    return true;
  }

  /**
   * Get cached blob
   */
  getCachedBlob(key: string): any | null {
    const entry = this.blobCache.get(key);
    if (entry) {
      entry.lastAccessed = Date.now();
      return entry.data;
    }
    return null;
  }

  /**
   * Evict least recently used items
   */
  private evictLRU(): void {
    let oldest: string | null = null;
    let oldestTime = Infinity;

    for (const [key, entry] of this.blobCache.entries()) {
      if (entry.lastAccessed < oldestTime) {
        oldestTime = entry.lastAccessed;
        oldest = key;
      }
    }

    if (oldest) {
      const entry = this.blobCache.get(oldest);
      if (entry) {
        this.cacheSize -= entry.size;
        this.blobCache.delete(oldest);
      }
    }
  }

  /**
   * Clear all cached data
   */
  clearCache(): void {
    this.blobCache.clear();
    this.cacheSize = 0;
  }

  /**
   * Estimate size of data in bytes
   */
  private estimateSize(data: any): number {
    if (typeof data === 'string') {
      return data.length * 2; // UTF-16 = 2 bytes per char
    }
    if (data instanceof ArrayBuffer) {
      return data.byteLength;
    }
    if (data instanceof Blob) {
      return data.size;
    }
    // Rough estimate for objects
    return JSON.stringify(data).length * 2;
  }

  /**
   * Get current memory usage stats
   */
  getStats() {
    return {
      cacheSize: this.cacheSize,
      cachedBlobs: this.blobCache.size,
      maxCacheSize: this.config.maxCacheSize,
      cacheUtilization: (this.cacheSize / this.config.maxCacheSize) * 100,
    };
  }

  /**
   * Start periodic cleanup
   */
  private startCleanupTimer(): void {
    if (this.cleanupTimer) return;

    this.cleanupTimer = window.setInterval(() => {
      this.cleanup();
    }, this.config.cleanupInterval);
  }

  /**
   * Stop cleanup timer
   */
  stopCleanupTimer(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  /**
   * Perform cleanup of old data
   */
  private cleanup(): void {
    const now = Date.now();
    const maxAge = 30 * 60 * 1000; // 30 minutes

    for (const [key, entry] of this.blobCache.entries()) {
      if (now - entry.lastAccessed > maxAge) {
        this.cacheSize -= entry.size;
        this.blobCache.delete(key);
      }
    }

    // Force garbage collection hint (not guaranteed to work)
    if (this.cacheSize > this.config.maxCacheSize * 0.8) {
      this.evictLRU();
    }
  }

  /**
   * Limit message history
   */
  shouldKeepMessage(index: number, total: number): boolean {
    return total - index <= this.config.maxMessageHistory;
  }

  /**
   * Destroy and cleanup
   */
  destroy(): void {
    this.stopCleanupTimer();
    this.clearCache();
  }
}

// Global memory manager instance
export const memoryManager = new MemoryManager();

/**
 * Debounce function for performance
 */
export function debounce<T extends (...args: any[]) => any>(
  func: T,
  wait: number
): (...args: Parameters<T>) => void {
  let timeout: number | null = null;

  return function executedFunction(...args: Parameters<T>) {
    const later = () => {
      timeout = null;
      func(...args);
    };

    if (timeout) {
      clearTimeout(timeout);
    }
    timeout = window.setTimeout(later, wait);
  };
}

/**
 * Throttle function for performance
 */
export function throttle<T extends (...args: any[]) => any>(
  func: T,
  limit: number
): (...args: Parameters<T>) => void {
  let inThrottle = false;

  return function executedFunction(...args: Parameters<T>) {
    if (!inThrottle) {
      func(...args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
}
