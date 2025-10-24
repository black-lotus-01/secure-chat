import { SecurityAuditLogger } from './audit-logger';

interface NotificationPreferences {
  keyRotation: boolean;
  keyCreation: boolean;
  keyDeletion: boolean;
  deviceAdded: boolean;
  deviceVerified: boolean;
  securityAlerts: boolean;
  backupCreated: boolean;
  backupRestored: boolean;
  loginAttempts: boolean;
  criticalEvents: boolean;
}

interface Notification {
  id: string;
  type: 'key_change' | 'device_change' | 'security_alert' | 'backup_event' | 'login_event';
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'error';
  timestamp: Date;
  read: boolean;
  actionRequired: boolean;
  metadata?: Record<string, any>;
}

export class SecurityNotificationManager {
  private notifications: Notification[] = [];
  private preferences: NotificationPreferences = {
    keyRotation: true,
    keyCreation: true,
    keyDeletion: true,
    deviceAdded: true,
    deviceVerified: true,
    securityAlerts: true,
    backupCreated: true,
    backupRestored: true,
    loginAttempts: true,
    criticalEvents: true
  };
  private listeners: Array<(notification: Notification) => void> = [];
  private auditLogger: SecurityAuditLogger;

  constructor(auditLogger: SecurityAuditLogger) {
    this.auditLogger = auditLogger;
    this.loadNotifications();
    this.loadPreferences();
    this.setupAuditLoggerListener();
  }

  /**
   * Create a new notification
   */
  createNotification(
    type: Notification['type'],
    title: string,
    message: string,
    severity: Notification['severity'] = 'info',
    actionRequired: boolean = false,
    metadata?: Record<string, any>
  ): Notification {
    const notification: Notification = {
      id: crypto.randomUUID(),
      type,
      title,
      message,
      severity,
      timestamp: new Date(),
      read: false,
      actionRequired,
      metadata
    };

    this.notifications.unshift(notification);
    this.saveNotifications();
    this.notifyListeners(notification);

    // Send browser notification if supported and permitted
    this.sendBrowserNotification(notification);

    return notification;
  }

  /**
   * Get all notifications
   */
  getNotifications(filters?: {
    read?: boolean;
    type?: Notification['type'];
    severity?: Notification['severity'];
    actionRequired?: boolean;
    limit?: number;
  }): Notification[] {
    let filtered = [...this.notifications];

    if (filters) {
      if (filters.read !== undefined) {
        filtered = filtered.filter(n => n.read === filters.read);
      }
      if (filters.type) {
        filtered = filtered.filter(n => n.type === filters.type);
      }
      if (filters.severity) {
        filtered = filtered.filter(n => n.severity === filters.severity);
      }
      if (filters.actionRequired !== undefined) {
        filtered = filtered.filter(n => n.actionRequired === filters.actionRequired);
      }
      if (filters.limit) {
        filtered = filtered.slice(0, filters.limit);
      }
    }

    return filtered;
  }

  /**
   * Mark notification as read
   */
  markAsRead(notificationId: string): boolean {
    const notification = this.notifications.find(n => n.id === notificationId);
    if (notification) {
      notification.read = true;
      this.saveNotifications();
      return true;
    }
    return false;
  }

  /**
   * Mark all notifications as read
   */
  markAllAsRead(): number {
    const unreadCount = this.notifications.filter(n => !n.read).length;
    this.notifications.forEach(n => n.read = true);
    this.saveNotifications();
    return unreadCount;
  }

  /**
   * Delete notification
   */
  deleteNotification(notificationId: string): boolean {
    const index = this.notifications.findIndex(n => n.id === notificationId);
    if (index > -1) {
      this.notifications.splice(index, 1);
      this.saveNotifications();
      return true;
    }
    return false;
  }

  /**
   * Clear all notifications
   */
  clearAllNotifications(): number {
    const count = this.notifications.length;
    this.notifications = [];
    this.saveNotifications();
    return count;
  }

  /**
   * Get notification preferences
   */
  getPreferences(): NotificationPreferences {
    return { ...this.preferences };
  }

  /**
   * Update notification preferences
   */
  updatePreferences(newPreferences: Partial<NotificationPreferences>): void {
    this.preferences = { ...this.preferences, ...newPreferences };
    this.savePreferences();
  }

  /**
   * Get notification statistics
   */
  getStatistics(): {
    total: number;
    unread: number;
    byType: Record<string, number>;
    bySeverity: Record<string, number>;
    actionRequired: number;
  } {
    const byType: Record<string, number> = {};
    const bySeverity: Record<string, number> = {};

    for (const notification of this.notifications) {
      byType[notification.type] = (byType[notification.type] || 0) + 1;
      bySeverity[notification.severity] = (bySeverity[notification.severity] || 0) + 1;
    }

    return {
      total: this.notifications.length,
      unread: this.notifications.filter(n => !n.read).length,
      byType,
      bySeverity,
      actionRequired: this.notifications.filter(n => n.actionRequired && !n.read).length
    };
  }

  /**
   * Subscribe to notifications
   */
  addEventListener(listener: (notification: Notification) => void): () => void {
    this.listeners.push(listener);
    return () => {
      const index = this.listeners.indexOf(listener);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  /**
   * Request browser notification permission
   */
  async requestNotificationPermission(): Promise<NotificationPermission> {
    if ('Notification' in window) {
      const permission = await Notification.requestPermission();
      return permission;
    }
    return 'denied';
  }

  /**
   * Check if browser notifications are supported and permitted
   */
  canSendBrowserNotifications(): boolean {
    return 'Notification' in window && Notification.permission === 'granted';
  }

  /**
   * Handle key change notifications
   */
  notifyKeyChange(
    action: 'created' | 'rotated' | 'deleted',
    keyId: string,
    keyName?: string
  ): void {
    const shouldNotify = this.preferences.keyCreation && action === 'created' ||
                        this.preferences.keyRotation && action === 'rotated' ||
                        this.preferences.keyDeletion && action === 'deleted';

    if (!shouldNotify) return;

    const actionLabels = {
      created: 'Created',
      rotated: 'Rotated',
      deleted: 'Deleted'
    };

    const severityMap = {
      created: 'info' as const,
      rotated: 'warning' as const,
      deleted: 'error' as const
    };

    this.createNotification(
      'key_change',
      `Key ${actionLabels[action]}`,
      `Cryptographic key "${keyName || keyId}" has been ${action}`,
      severityMap[action],
      action === 'deleted',
      { keyId, action }
    );
  }

  /**
   * Handle device change notifications
   */
  notifyDeviceChange(
    action: 'added' | 'verified' | 'removed',
    deviceId: string,
    deviceName?: string
  ): void {
    const shouldNotify = this.preferences.deviceAdded && action === 'added' ||
                        this.preferences.deviceVerified && action === 'verified';

    if (!shouldNotify) return;

    const actionLabels = {
      added: 'Added',
      verified: 'Verified',
      removed: 'Removed'
    };

    this.createNotification(
      'device_change',
      `Device ${actionLabels[action]}`,
      `Device "${deviceName || deviceId}" has been ${action}`,
      action === 'verified' ? 'info' : 'warning',
      action === 'added',
      { deviceId, action }
    );
  }

  /**
   * Handle security alerts
   */
  notifySecurityAlert(
    alert: string,
    severity: Notification['severity'] = 'warning',
    actionRequired: boolean = true
  ): void {
    if (!this.preferences.securityAlerts) return;

    this.createNotification(
      'security_alert',
      'Security Alert',
      alert,
      severity,
      actionRequired
    );
  }

  /**
   * Handle backup events
   */
  notifyBackupEvent(
    action: 'created' | 'restored',
    details?: string
  ): void {
    const shouldNotify = this.preferences.backupCreated && action === 'created' ||
                        this.preferences.backupRestored && action === 'restored';

    if (!shouldNotify) return;

    this.createNotification(
      'backup_event',
      `Backup ${action === 'created' ? 'Created' : 'Restored'}`,
      details || `Security backup has been ${action}`,
      'info',
      false,
      { action }
    );
  }

  /**
   * Clean old notifications
   */
  cleanOldNotifications(olderThanDays: number = 30): number {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    const initialCount = this.notifications.length;
    this.notifications = this.notifications.filter(
      notification => notification.timestamp >= cutoffDate
    );

    const removedCount = initialCount - this.notifications.length;
    if (removedCount > 0) {
      this.saveNotifications();
    }

    return removedCount;
  }

  /**
   * Setup audit logger listener to create notifications from security events
   */
  private setupAuditLoggerListener(): void {
    this.auditLogger.addEventListener((event) => {
      // Convert audit events to notifications based on preferences
      switch (event.eventType) {
        case 'key_created':
          if (this.preferences.keyCreation) {
            this.createNotification(
              'key_change',
              'New Key Created',
              event.description,
              'info',
              false,
              { eventId: event.id }
            );
          }
          break;

        case 'key_rotated':
          if (this.preferences.keyRotation) {
            this.createNotification(
              'key_change',
              'Key Rotated',
              event.description,
              'warning',
              false,
              { eventId: event.id }
            );
          }
          break;

        case 'device_added':
          if (this.preferences.deviceAdded) {
            this.createNotification(
              'device_change',
              'New Device Added',
              event.description,
              'warning',
              true,
              { eventId: event.id }
            );
          }
          break;

        case 'login_attempt':
          if (this.preferences.loginAttempts && event.metadata?.success === false) {
            this.createNotification(
              'login_event',
              'Failed Login Attempt',
              event.description,
              'warning',
              true,
              { eventId: event.id }
            );
          }
          break;
      }

      // Handle critical events
      if (event.severity === 'critical' && this.preferences.criticalEvents) {
        this.createNotification(
          'security_alert',
          'Critical Security Event',
          event.description,
          'error',
          true,
          { eventId: event.id }
        );
      }
    });
  }

  /**
   * Send browser notification
   */
  private sendBrowserNotification(notification: Notification): void {
    if (!this.canSendBrowserNotifications()) return;

    const options: NotificationOptions = {
      body: notification.message,
      icon: this.getNotificationIcon(notification.type),
      badge: '/icon-192.png',
      tag: notification.type,
      requireInteraction: notification.actionRequired
    };

    try {
      new window.Notification(notification.title, options);
    } catch (error) {
      console.error('Failed to send browser notification:', error);
    }
  }

  /**
   * Get icon for notification type
   */
  private getNotificationIcon(type: Notification['type']): string {
    const icons = {
      key_change: '/icons/key.png',
      device_change: '/icons/device.png',
      security_alert: '/icons/security.png',
      backup_event: '/icons/backup.png',
      login_event: '/icons/login.png'
    };

    return icons[type] || '/icon-192.png';
  }

  /**
   * Notify listeners
   */
  private notifyListeners(notification: Notification): void {
    for (const listener of this.listeners) {
      try {
        listener(notification);
      } catch (error) {
        console.error('Error notifying notification listener:', error);
      }
    }
  }

  /**
   * Save notifications to storage
   */
  private saveNotifications(): void {
    try {
      localStorage.setItem('security_notifications', JSON.stringify(this.notifications));
    } catch (error) {
      console.error('Failed to save notifications:', error);
    }
  }

  /**
   * Load notifications from storage
   */
  private loadNotifications(): void {
    try {
      const saved = localStorage.getItem('security_notifications');
      if (saved) {
        this.notifications = JSON.parse(saved, (key, value) => {
          if (key === 'timestamp') {
            return new Date(value);
          }
          return value;
        });
      }
    } catch (error) {
      console.error('Failed to load notifications:', error);
      this.notifications = [];
    }
  }

  /**
   * Save preferences to storage
   */
  private savePreferences(): void {
    try {
      localStorage.setItem('notification_preferences', JSON.stringify(this.preferences));
    } catch (error) {
      console.error('Failed to save notification preferences:', error);
    }
  }

  /**
   * Load preferences from storage
   */
  private loadPreferences(): void {
    try {
      const saved = localStorage.getItem('notification_preferences');
      if (saved) {
        this.preferences = { ...this.preferences, ...JSON.parse(saved) };
      }
    } catch (error) {
      console.error('Failed to load notification preferences:', error);
    }
  }
}