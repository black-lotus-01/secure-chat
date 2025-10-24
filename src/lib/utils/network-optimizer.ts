/**
 * Network optimization utilities
 * Request batching, compression, connection pooling
 */

export interface RequestBatch {
  id: string;
  requests: Array<{
    id: string;
    url: string;
    method: string;
    body?: any;
    headers?: Record<string, string>;
  }>;
  timestamp: number;
}

export class NetworkOptimizer {
  private requestQueue: Map<string, any[]> = new Map();
  private batchTimer: Map<string, number> = new Map();
  private readonly batchDelay = 100; // ms
  private readonly maxBatchSize = 10;
  private connectionType: string = 'unknown';
  private effectiveType: string = 'unknown';

  constructor() {
    this.detectConnectionType();
    this.setupConnectionMonitoring();
  }

  private detectConnectionType() {
    // @ts-ignore - Network Information API
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    
    if (connection) {
      this.connectionType = connection.type || 'unknown';
      this.effectiveType = connection.effectiveType || 'unknown';
    }
  }

  private setupConnectionMonitoring() {
    // @ts-ignore
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    
    if (connection) {
      connection.addEventListener('change', () => {
        this.detectConnectionType();
      });
    }
  }

  /**
   * Batch similar requests together
   */
  async batchRequest<T>(
    endpoint: string,
    request: any,
    executor: (batch: any[]) => Promise<T[]>
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      // Add to queue
      if (!this.requestQueue.has(endpoint)) {
        this.requestQueue.set(endpoint, []);
      }

      const queue = this.requestQueue.get(endpoint)!;
      queue.push({ request, resolve, reject });

      // Clear existing timer
      const existingTimer = this.batchTimer.get(endpoint);
      if (existingTimer) {
        clearTimeout(existingTimer);
      }

      // Set new timer
      const timer = window.setTimeout(async () => {
        const requests = this.requestQueue.get(endpoint) || [];
        this.requestQueue.delete(endpoint);
        this.batchTimer.delete(endpoint);

        if (requests.length === 0) return;

        try {
          const batch = requests.map(r => r.request);
          const results = await executor(batch);

          requests.forEach((req, index) => {
            req.resolve(results[index]);
          });
        } catch (error) {
          requests.forEach(req => req.reject(error));
        }
      }, this.batchDelay);

      this.batchTimer.set(endpoint, timer);

      // Force execution if batch is full
      if (queue.length >= this.maxBatchSize) {
        clearTimeout(timer);
        this.batchTimer.delete(endpoint);
        
        const requests = this.requestQueue.get(endpoint) || [];
        this.requestQueue.delete(endpoint);

        executor(requests.map(r => r.request))
          .then(results => {
            requests.forEach((req, index) => req.resolve(results[index]));
          })
          .catch(error => {
            requests.forEach(req => req.reject(error));
          });
      }
    });
  }

  /**
   * Compress data before sending
   */
  async compressData(data: string): Promise<Uint8Array> {
    const encoder = new TextEncoder();
    const encodedData = encoder.encode(data);

    // Use CompressionStream if available
    if ('CompressionStream' in window) {
      const stream = new Blob([encodedData])
        .stream()
        .pipeThrough(new CompressionStream('gzip'));

      const compressedBlob = await new Response(stream).blob();
      return new Uint8Array(await compressedBlob.arrayBuffer());
    }

    return encodedData;
  }

  /**
   * Decompress received data
   */
  async decompressData(data: Uint8Array): Promise<string> {
    if ('DecompressionStream' in window) {
      // Convert to ArrayBuffer for Blob constructor
      const arrayBuffer = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
      const stream = new Blob([arrayBuffer])
        .stream()
        .pipeThrough(new DecompressionStream('gzip'));

      const decompressedBlob = await new Response(stream).blob();
      return await decompressedBlob.text();
    }

    const decoder = new TextDecoder();
    return decoder.decode(data);
  }

  /**
   * Get recommended chunk size based on connection
   */
  getOptimalChunkSize(): number {
    switch (this.effectiveType) {
      case 'slow-2g':
        return 32 * 1024; // 32KB
      case '2g':
        return 64 * 1024; // 64KB
      case '3g':
        return 128 * 1024; // 128KB
      case '4g':
      default:
        return 256 * 1024; // 256KB
    }
  }

  /**
   * Get recommended polling interval based on connection
   */
  getOptimalPollingInterval(): number {
    switch (this.effectiveType) {
      case 'slow-2g':
        return 120000; // 2 minutes
      case '2g':
        return 60000; // 1 minute
      case '3g':
        return 45000; // 45 seconds
      case '4g':
      default:
        return 30000; // 30 seconds
    }
  }

  /**
   * Check if connection is good enough for operation
   */
  isConnectionGood(): boolean {
    return this.effectiveType === '4g' || this.effectiveType === '3g';
  }

  /**
   * Get connection stats
   */
  getConnectionStats() {
    // @ts-ignore
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    
    return {
      type: this.connectionType,
      effectiveType: this.effectiveType,
      downlink: connection?.downlink || null,
      rtt: connection?.rtt || null,
      saveData: connection?.saveData || false,
    };
  }

  /**
   * Request with timeout
   */
  async fetchWithTimeout(
    url: string,
    options: RequestInit = {},
    timeout: number = 30000
  ): Promise<Response> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeout);

    try {
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      return response;
    } catch (error) {
      clearTimeout(timeoutId);
      throw error;
    }
  }

  /**
   * Retry failed requests with exponential backoff
   */
  async fetchWithRetry(
    url: string,
    options: RequestInit = {},
    maxRetries: number = 3
  ): Promise<Response> {
    let lastError: Error | null = null;

    for (let i = 0; i < maxRetries; i++) {
      try {
        const response = await this.fetchWithTimeout(url, options);
        
        if (response.ok) {
          return response;
        }

        // Don't retry 4xx errors (client errors)
        if (response.status >= 400 && response.status < 500) {
          return response;
        }
      } catch (error) {
        lastError = error instanceof Error ? error : new Error('Unknown error');
        
        // Wait before retry with exponential backoff
        if (i < maxRetries - 1) {
          await new Promise(resolve => setTimeout(resolve, Math.pow(2, i) * 1000));
        }
      }
    }

    throw lastError || new Error('Max retries exceeded');
  }

  /**
   * Cleanup
   */
  destroy() {
    this.batchTimer.forEach(timer => clearTimeout(timer));
    this.batchTimer.clear();
    this.requestQueue.clear();
  }
}

export const networkOptimizer = new NetworkOptimizer();
