import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface BlockedContact {
  id: string;
  blocked_device_id: string;
  blocked_at: string;
  reason?: string;
}

interface PinnedContact {
  id: string;
  pinned_device_id: string;
  pinned_at: string;
  pin_order: number;
}

export function useContactManagement(deviceId: string) {
  const [blockedContacts, setBlockedContacts] = useState<BlockedContact[]>([]);
  const [pinnedContacts, setPinnedContacts] = useState<PinnedContact[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!deviceId) return;
    loadBlockedContacts();
    loadPinnedContacts();
  }, [deviceId]);

  const loadBlockedContacts = async () => {
    try {
      const { data, error } = await supabase
        .from('blocked_contacts')
        .select('*')
        .eq('blocker_device_id', deviceId);

      if (error) throw error;
      setBlockedContacts(data || []);
    } catch (error) {
      console.error('Error loading blocked contacts:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadPinnedContacts = async () => {
    try {
      const { data, error } = await supabase
        .from('pinned_contacts')
        .select('*')
        .eq('device_id', deviceId)
        .order('pin_order', { ascending: true });

      if (error) throw error;
      setPinnedContacts(data || []);
    } catch (error) {
      console.error('Error loading pinned contacts:', error);
    }
  };

  const blockContact = async (contactDeviceId: string, reason?: string) => {
    try {
      const { error } = await supabase
        .from('blocked_contacts')
        .insert({
          blocker_device_id: deviceId,
          blocked_device_id: contactDeviceId,
          reason
        });

      if (error) throw error;
      await loadBlockedContacts();
      toast.success('Contact blocked');
    } catch (error) {
      console.error('Error blocking contact:', error);
      toast.error('Failed to block contact');
    }
  };

  const unblockContact = async (contactDeviceId: string) => {
    try {
      const { error } = await supabase
        .from('blocked_contacts')
        .delete()
        .eq('blocker_device_id', deviceId)
        .eq('blocked_device_id', contactDeviceId);

      if (error) throw error;
      await loadBlockedContacts();
      toast.success('Contact unblocked');
    } catch (error) {
      console.error('Error unblocking contact:', error);
      toast.error('Failed to unblock contact');
    }
  };

  const pinContact = async (contactDeviceId: string) => {
    try {
      const maxOrder = pinnedContacts.reduce((max, c) => Math.max(max, c.pin_order), -1);
      
      const { error } = await supabase
        .from('pinned_contacts')
        .insert({
          device_id: deviceId,
          pinned_device_id: contactDeviceId,
          pin_order: maxOrder + 1
        });

      if (error) throw error;
      await loadPinnedContacts();
      toast.success('Contact pinned');
    } catch (error) {
      console.error('Error pinning contact:', error);
      toast.error('Failed to pin contact');
    }
  };

  const unpinContact = async (contactDeviceId: string) => {
    try {
      const { error } = await supabase
        .from('pinned_contacts')
        .delete()
        .eq('device_id', deviceId)
        .eq('pinned_device_id', contactDeviceId);

      if (error) throw error;
      await loadPinnedContacts();
      toast.success('Contact unpinned');
    } catch (error) {
      console.error('Error unpinning contact:', error);
      toast.error('Failed to unpin contact');
    }
  };

  const isBlocked = (contactDeviceId: string) => {
    return blockedContacts.some(c => c.blocked_device_id === contactDeviceId);
  };

  const isPinned = (contactDeviceId: string) => {
    return pinnedContacts.some(c => c.pinned_device_id === contactDeviceId);
  };

  return {
    blockedContacts,
    pinnedContacts,
    isLoading,
    blockContact,
    unblockContact,
    pinContact,
    unpinContact,
    isBlocked,
    isPinned
  };
}
