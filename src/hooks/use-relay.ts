import React, { useState, useEffect, useCallback } from 'react';
import { RelayClient } from '@/lib/relay/relay-client';
import { RelayStats } from '@/lib/relay/types';
import { batteryOptimizer } from '@/lib/utils/battery-optimizer';
import { networkOptimizer } from '@/lib/utils/network-optimizer';

interface UseRelayOptions {
  deviceId: string;
  autoStart?: boolean;
  pollingInterval?: number;
}

interface UseRelayReturn {
  client: RelayClient;
  isOnline: boolean;
  stats: RelayStats | null;
  pendingMessages: any[];
  isPolling: boolean;
  error: string | null;
  storeMessage: (recipientId: string, content: string, options?: any) => Promise<{ success: boolean; messageId?: string; error?: string }>;
  getMessages: () => Promise<void>;
  confirmDelivery: (messageId: string, metadata?: any) => Promise<void>;
  startPolling: () => void;
  stopPolling: () => void;
  refreshStats: () => Promise<void>;
  ping: () => Promise<void>;
}

export function useRelay(options: UseRelayOptions): UseRelayReturn {
  const [client] = useState(() => new RelayClient(options.deviceId));
  const [isOnline, setIsOnline] = useState(false);
  const [stats, setStats] = useState<RelayStats | null>(null);
  const [pendingMessages, setPendingMessages] = useState<any[]>([]);
  const [isPolling, setIsPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stopPollingFn, setStopPollingFn] = useState<(() => void) | null>(null);

  const ping = useCallback(async () => {
    try {
      const result = await client.ping();
      setIsOnline(result.success);
      if (!result.success) {
        setError(result.error || 'Ping failed');
      } else {
        setError(null);
      }
    } catch (err) {
      setIsOnline(false);
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  }, [client]);

  const refreshStats = useCallback(async () => {
    try {
      const result = await client.getStats();
      if (result.success && result.stats) {
        setStats(result.stats);
      } else {
        setError(result.error || 'Failed to get stats');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  }, [client]);

  const getMessages = useCallback(async () => {
    try {
      const result = await client.getMessages();
      if (result.success && result.messages) {
        setPendingMessages(result.messages);
        setError(null);
      } else {
        setError(result.error || 'Failed to get messages');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  }, [client]);

  const storeMessage = useCallback(async (
    recipientId: string, 
    content: string, 
    options: {
      contentType?: string;
      expiresInHours?: number;
      priority?: number;
      metadata?: any;
    } = {}
  ) => {
    try {
      const result = await client.storeMessage(
        recipientId,
        content,
        options.contentType,
        options.expiresInHours,
        options.priority,
        options.metadata
      );
      
      if (!result.success) {
        setError(result.error || 'Failed to store message');
      } else {
        setError(null);
        // Refresh stats after successful send
        refreshStats();
      }
      
      return result;
    } catch (err) {
      const error = err instanceof Error ? err.message : 'Unknown error';
      setError(error);
      return { success: false, error };
    }
  }, [client, refreshStats]);

  const confirmDelivery = useCallback(async (messageId: string, metadata?: any) => {
    try {
      const result = await client.confirmDelivery(messageId, metadata);
      if (!result.success) {
        setError(result.error || 'Failed to confirm delivery');
      } else {
        setError(null);
        // Remove confirmed message from pending list
        setPendingMessages(prev => prev.filter(msg => msg.id !== messageId));
        // Refresh stats
        refreshStats();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    }
  }, [client, refreshStats]);

  const startPolling = useCallback(() => {
    if (isPolling || stopPollingFn) return;

    setIsPolling(true);
    
    // Use optimized polling interval based on battery and network
    const batteryStrategy = batteryOptimizer.getStrategy();
    const networkInterval = networkOptimizer.getOptimalPollingInterval();
    const optimizedInterval = Math.max(
      batteryStrategy.pollingInterval,
      networkInterval,
      options.pollingInterval || 30000
    );

    const stopFn = client.startPolling(
      optimizedInterval,
      (messages) => {
        setPendingMessages(messages);
        setError(null);
      },
      (error) => {
        setError(error);
        setIsOnline(false);
      }
    );
    
    setStopPollingFn(() => stopFn);

    // Subscribe to battery changes to adjust polling
    const unsubscribe = batteryOptimizer.subscribe((strategy) => {
      if (isPolling) {
        stopPolling();
        setTimeout(() => startPolling(), 100);
      }
    });

    return () => unsubscribe();
  }, [client, isPolling, stopPollingFn, options.pollingInterval]);

  const stopPolling = useCallback(() => {
    if (stopPollingFn) {
      stopPollingFn();
      setStopPollingFn(null);
      setIsPolling(false);
    }
  }, [stopPollingFn]);

  // Initial setup
  useEffect(() => {
    ping();
    refreshStats();
    
    if (options.autoStart !== false) {
      getMessages();
      if (options.autoStart) {
        startPolling();
      }
    }
  }, [ping, refreshStats, getMessages, startPolling, options.autoStart]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopPolling();
    };
  }, [stopPolling]);

  return {
    client,
    isOnline,
    stats,
    pendingMessages,
    isPolling,
    error,
    storeMessage,
    getMessages,
    confirmDelivery,
    startPolling,
    stopPolling,
    refreshStats,
    ping
  };
}