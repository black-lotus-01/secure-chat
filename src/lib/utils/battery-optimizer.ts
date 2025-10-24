/**
 * Battery optimization utilities
 * Adjusts polling intervals and reduces resource usage when battery is low
 */

export interface BatteryStatus {
  level: number; // 0-1
  charging: boolean;
  chargingTime: number | null;
  dischargingTime: number | null;
}

export interface OptimizationStrategy {
  pollingInterval: number;
  enableAnimations: boolean;
  enableBackgroundSync: boolean;
  maxConcurrentUploads: number;
  imageQuality: number; // 0-1
}

export class BatteryOptimizer {
  private battery: any = null;
  private listeners: Set<(strategy: OptimizationStrategy) => void> = new Set();
  private currentStrategy: OptimizationStrategy;
  private isSupported = false;

  constructor() {
    this.currentStrategy = this.getNormalStrategy();
    this.initialize();
  }

  private async initialize() {
    try {
      // @ts-ignore - Battery API not in all browsers
      if ('getBattery' in navigator) {
        // @ts-ignore
        this.battery = await navigator.getBattery();
        this.isSupported = true;
        this.setupListeners();
        this.updateStrategy();
      }
    } catch (error) {
      console.warn('Battery API not supported:', error);
    }
  }

  private setupListeners() {
    if (!this.battery) return;

    this.battery.addEventListener('levelchange', () => this.updateStrategy());
    this.battery.addEventListener('chargingchange', () => this.updateStrategy());
  }

  private updateStrategy() {
    const status = this.getStatus();
    const newStrategy = this.calculateStrategy(status);
    
    if (JSON.stringify(newStrategy) !== JSON.stringify(this.currentStrategy)) {
      this.currentStrategy = newStrategy;
      this.notifyListeners();
    }
  }

  private calculateStrategy(status: BatteryStatus): OptimizationStrategy {
    // If charging or unsupported, use normal strategy
    if (!this.isSupported || status.charging) {
      return this.getNormalStrategy();
    }

    // Low battery (< 20%)
    if (status.level < 0.2) {
      return {
        pollingInterval: 120000, // 2 minutes
        enableAnimations: false,
        enableBackgroundSync: false,
        maxConcurrentUploads: 1,
        imageQuality: 0.6,
      };
    }

    // Medium battery (20-50%)
    if (status.level < 0.5) {
      return {
        pollingInterval: 60000, // 1 minute
        enableAnimations: true,
        enableBackgroundSync: true,
        maxConcurrentUploads: 2,
        imageQuality: 0.75,
      };
    }

    // Good battery (> 50%)
    return this.getNormalStrategy();
  }

  private getNormalStrategy(): OptimizationStrategy {
    return {
      pollingInterval: 30000, // 30 seconds
      enableAnimations: true,
      enableBackgroundSync: true,
      maxConcurrentUploads: 3,
      imageQuality: 0.9,
    };
  }

  getStatus(): BatteryStatus {
    if (!this.battery) {
      return {
        level: 1,
        charging: true,
        chargingTime: null,
        dischargingTime: null,
      };
    }

    return {
      level: this.battery.level,
      charging: this.battery.charging,
      chargingTime: this.battery.chargingTime,
      dischargingTime: this.battery.dischargingTime,
    };
  }

  getStrategy(): OptimizationStrategy {
    return this.currentStrategy;
  }

  /**
   * Subscribe to strategy changes
   */
  subscribe(callback: (strategy: OptimizationStrategy) => void): () => void {
    this.listeners.add(callback);
    callback(this.currentStrategy); // Immediate callback with current strategy

    return () => {
      this.listeners.delete(callback);
    };
  }

  private notifyListeners() {
    this.listeners.forEach(callback => callback(this.currentStrategy));
  }

  /**
   * Get optimized polling interval based on battery level
   */
  getPollingInterval(): number {
    return this.currentStrategy.pollingInterval;
  }

  /**
   * Check if animations should be enabled
   */
  shouldEnableAnimations(): boolean {
    return this.currentStrategy.enableAnimations;
  }

  /**
   * Get recommended image quality
   */
  getImageQuality(): number {
    return this.currentStrategy.imageQuality;
  }

  /**
   * Check if battery is low
   */
  isBatteryLow(): boolean {
    const status = this.getStatus();
    return !status.charging && status.level < 0.2;
  }

  /**
   * Cleanup
   */
  destroy() {
    this.listeners.clear();
    if (this.battery) {
      this.battery.removeEventListener('levelchange', () => this.updateStrategy());
      this.battery.removeEventListener('chargingchange', () => this.updateStrategy());
    }
  }
}

export const batteryOptimizer = new BatteryOptimizer();
