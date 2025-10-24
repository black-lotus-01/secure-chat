import { useEffect, useCallback, useState } from 'react';
import { toast } from 'sonner';
import { useToast as useRadixToast } from '@/hooks/use-toast';

export type NotificationType = 
  | 'message' 
  | 'file_transfer' 
  | 'connection' 
  | 'security' 
  | 'error' 
  | 'success' 
  | 'info';

export interface NotificationConfig {
  enableDesktop: boolean;
  enableToast: boolean;
  enableSound: boolean;
}

interface UseNotificationsReturn {
  showNotification: (
    type: NotificationType,
    title: string,
    message: string,
    options?: { action?: () => void; actionLabel?: string }
  ) => void;
  requestPermission: () => Promise<boolean>;
  hasPermission: boolean;
  config: NotificationConfig;
  updateConfig: (config: Partial<NotificationConfig>) => void;
}

const DEFAULT_CONFIG: NotificationConfig = {
  enableDesktop: true,
  enableToast: true,
  enableSound: false,
};

export function useNotifications(): UseNotificationsReturn {
  const [hasPermission, setHasPermission] = useState(false);
  const [config, setConfig] = useState<NotificationConfig>(() => {
    const saved = localStorage.getItem('notification-config');
    return saved ? JSON.parse(saved) : DEFAULT_CONFIG;
  });
  const { toast: radixToast } = useRadixToast();

  useEffect(() => {
    if ('Notification' in window) {
      setHasPermission(Notification.permission === 'granted');
    }
  }, []);

  const requestPermission = useCallback(async () => {
    if (!('Notification' in window)) {
      return false;
    }

    if (Notification.permission === 'granted') {
      setHasPermission(true);
      return true;
    }

    if (Notification.permission !== 'denied') {
      const permission = await Notification.requestPermission();
      const granted = permission === 'granted';
      setHasPermission(granted);
      return granted;
    }

    return false;
  }, []);

  const updateConfig = useCallback((newConfig: Partial<NotificationConfig>) => {
    setConfig((prev) => {
      const updated = { ...prev, ...newConfig };
      localStorage.setItem('notification-config', JSON.stringify(updated));
      return updated;
    });
  }, []);

  const showNotification = useCallback(
    (
      type: NotificationType,
      title: string,
      message: string,
      options?: { action?: () => void; actionLabel?: string }
    ) => {
      // Show toast notification
      if (config.enableToast) {
        const toastConfig = {
          description: message,
          action: options?.action && options?.actionLabel
            ? {
                label: options.actionLabel,
                onClick: options.action,
              }
            : undefined,
        };

        switch (type) {
          case 'error':
            toast.error(title, toastConfig);
            break;
          case 'success':
            toast.success(title, toastConfig);
            break;
          case 'security':
            toast.warning(title, toastConfig);
            radixToast({
              title,
              description: message,
              variant: 'destructive',
            });
            break;
          case 'file_transfer':
            toast.info(title, toastConfig);
            break;
          case 'connection':
            toast.info(title, toastConfig);
            break;
          default:
            toast(title, toastConfig);
        }
      }

      // Show desktop notification
      if (
        config.enableDesktop &&
        hasPermission &&
        'Notification' in window &&
        document.hidden
      ) {
        try {
          const notification = new Notification(title, {
            body: message,
            icon: '/favicon.ico',
            badge: '/favicon.ico',
            tag: type,
            requireInteraction: type === 'security',
          });

          if (options?.action) {
            notification.onclick = () => {
              window.focus();
              options.action?.();
              notification.close();
            };
          }

          setTimeout(() => notification.close(), 5000);
        } catch (error) {
          console.error('Failed to show desktop notification:', error);
        }
      }

      // Play sound (if enabled)
      if (config.enableSound) {
        try {
          const audio = new Audio('/notification.mp3');
          audio.volume = 0.3;
          audio.play().catch(() => {
            // Silently fail if audio playback is blocked
          });
        } catch (error) {
          // Ignore audio errors
        }
      }
    },
    [config, hasPermission, radixToast]
  );

  return {
    showNotification,
    requestPermission,
    hasPermission,
    config,
    updateConfig,
  };
}
