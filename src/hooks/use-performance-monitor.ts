import { useState, useEffect } from 'react';
import { memoryManager } from '@/lib/utils/memory-manager';
import { batteryOptimizer } from '@/lib/utils/battery-optimizer';
import { networkOptimizer } from '@/lib/utils/network-optimizer';

export interface PerformanceMetrics {
  memory: {
    cacheSize: number;
    cachedBlobs: number;
    cacheUtilization: number;
  };
  battery: {
    level: number;
    charging: boolean;
    isLow: boolean;
  };
  network: {
    type: string;
    effectiveType: string;
    isGood: boolean;
    downlink: number | null;
    rtt: number | null;
  };
}

/**
 * Monitor performance metrics for debugging and optimization
 */
export function usePerformanceMonitor() {
  const [metrics, setMetrics] = useState<PerformanceMetrics | null>(null);

  useEffect(() => {
    const updateMetrics = () => {
      const memoryStats = memoryManager.getStats();
      const batteryStatus = batteryOptimizer.getStatus();
      const networkStats = networkOptimizer.getConnectionStats();

      setMetrics({
        memory: memoryStats,
        battery: {
          level: batteryStatus.level,
          charging: batteryStatus.charging,
          isLow: batteryOptimizer.isBatteryLow(),
        },
        network: {
          type: networkStats.type,
          effectiveType: networkStats.effectiveType,
          isGood: networkOptimizer.isConnectionGood(),
          downlink: networkStats.downlink,
          rtt: networkStats.rtt,
        },
      });
    };

    updateMetrics();
    const interval = setInterval(updateMetrics, 5000); // Update every 5s

    return () => clearInterval(interval);
  }, []);

  return metrics;
}
