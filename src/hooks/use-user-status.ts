import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';

export type UserStatus = 'online' | 'away' | 'offline';

interface UserStatusData {
  device_id: string;
  status: UserStatus;
  status_message?: string;
  last_seen: string;
}

export function useUserStatus(deviceId: string) {
  const [status, setStatus] = useState<UserStatus>('offline');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [contactStatuses, setContactStatuses] = useState<Map<string, UserStatusData>>(new Map());

  useEffect(() => {
    if (!deviceId) return;

    // Load current status
    loadStatus();

    // Subscribe to status changes
    const channel = supabase
      .channel('user-status-changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'user_status'
        },
        (payload) => {
          if (payload.new) {
            const statusData = payload.new as UserStatusData;
            setContactStatuses(prev => new Map(prev).set(statusData.device_id, statusData));
            
            if (statusData.device_id === deviceId) {
              setStatus(statusData.status);
              setStatusMessage(statusData.status_message || '');
            }
          }
        }
      )
      .subscribe();

    // Update status to online when component mounts
    updateStatus('online');

    // Set up heartbeat to keep status updated
    const heartbeat = setInterval(() => {
      updateLastSeen();
    }, 30000); // Every 30 seconds

    return () => {
      supabase.removeChannel(channel);
      clearInterval(heartbeat);
      updateStatus('offline');
    };
  }, [deviceId]);

  const loadStatus = async () => {
    try {
      const { data, error } = await supabase
        .from('user_status')
        .select('*');

      if (error) throw error;

      const statusMap = new Map<string, UserStatusData>();
      data?.forEach(item => {
        statusMap.set(item.device_id, item as UserStatusData);
        if (item.device_id === deviceId) {
          setStatus(item.status as UserStatus);
          setStatusMessage(item.status_message || '');
        }
      });
      setContactStatuses(statusMap);
    } catch (error) {
      console.error('Error loading status:', error);
    }
  };

  const updateStatus = async (newStatus: UserStatus, message?: string) => {
    try {
      const { error } = await supabase
        .from('user_status')
        .upsert({
          device_id: deviceId,
          status: newStatus,
          status_message: message || statusMessage,
          last_seen: new Date().toISOString()
        });

      if (error) throw error;
      setStatus(newStatus);
      if (message !== undefined) setStatusMessage(message);
    } catch (error) {
      console.error('Error updating status:', error);
    }
  };

  const updateLastSeen = async () => {
    try {
      await supabase.rpc('update_user_status_last_seen', {
        device_id_param: deviceId
      });
    } catch (error) {
      console.error('Error updating last seen:', error);
    }
  };

  const getContactStatus = (contactDeviceId: string): UserStatusData | null => {
    return contactStatuses.get(contactDeviceId) || null;
  };

  return {
    status,
    statusMessage,
    updateStatus,
    getContactStatus,
    contactStatuses
  };
}
