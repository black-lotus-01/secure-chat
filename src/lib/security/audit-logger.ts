interface SecurityEvent {
  id: string;
  timestamp: Date;
  eventType: 'key_created' | 'key_rotated' | 'key_deleted' | 'backup_created' | 'backup_restored' | 
            'device_added' | 'device_verified' | 'device_removed' | 'login_attempt' | 'settings_changed';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  deviceId?: string;
  keyId?: string;
  userId?: string;
  metadata?: Record<string, any>;
  resolved?: boolean;
  resolvedAt?: Date;
  resolvedBy?: string;
}

interface SecurityMetrics {
  totalEvents: number;
  criticalEvents: number;
  unResolvedEvents: number;
  recentEvents: number;
  deviceTrustScore: number;
  keyHealthScore: number;
}

export class SecurityAuditLogger {
  private events: SecurityEvent[] = [];
  private listeners: Array<(event: SecurityEvent) => void> = [];
  private readonly MAX_EVENTS = 10000;

  constructor() {
    this.loadEvents();
  }

  /**
   * Log a security event
   */
  logEvent(
    eventType: SecurityEvent['eventType'],
    description: string,
    severity: SecurityEvent['severity'] = 'low',
    metadata?: Record<string, any>
  ): SecurityEvent {
    const event: SecurityEvent = {
      id: crypto.randomUUID(),
      timestamp: new Date(),
      eventType,
      severity,
      description,
      metadata,
      resolved: false
    };

    // Add device/user context if available
    if (metadata?.deviceId) event.deviceId = metadata.deviceId;
    if (metadata?.keyId) event.keyId = metadata.keyId;
    if (metadata?.userId) event.userId = metadata.userId;

    this.events.unshift(event);

    // Trim events if exceeding limit
    if (this.events.length > this.MAX_EVENTS) {
      this.events = this.events.slice(0, this.MAX_EVENTS);
    }

    this.saveEvents();
    this.notifyListeners(event);

    // Auto-escalate critical events
    if (severity === 'critical') {
      this.handleCriticalEvent(event);
    }

    return event;
  }

  /**
   * Get all security events
   */
  getEvents(filters?: {
    eventType?: SecurityEvent['eventType'];
    severity?: SecurityEvent['severity'];
    deviceId?: string;
    keyId?: string;
    resolved?: boolean;
    fromDate?: Date;
    toDate?: Date;
    limit?: number;
  }): SecurityEvent[] {
    let filteredEvents = [...this.events];

    if (filters) {
      if (filters.eventType) {
        filteredEvents = filteredEvents.filter(e => e.eventType === filters.eventType);
      }
      if (filters.severity) {
        filteredEvents = filteredEvents.filter(e => e.severity === filters.severity);
      }
      if (filters.deviceId) {
        filteredEvents = filteredEvents.filter(e => e.deviceId === filters.deviceId);
      }
      if (filters.keyId) {
        filteredEvents = filteredEvents.filter(e => e.keyId === filters.keyId);
      }
      if (filters.resolved !== undefined) {
        filteredEvents = filteredEvents.filter(e => e.resolved === filters.resolved);
      }
      if (filters.fromDate) {
        filteredEvents = filteredEvents.filter(e => e.timestamp >= filters.fromDate!);
      }
      if (filters.toDate) {
        filteredEvents = filteredEvents.filter(e => e.timestamp <= filters.toDate!);
      }
      if (filters.limit) {
        filteredEvents = filteredEvents.slice(0, filters.limit);
      }
    }

    return filteredEvents;
  }

  /**
   * Mark an event as resolved
   */
  resolveEvent(eventId: string, resolvedBy: string): boolean {
    const event = this.events.find(e => e.id === eventId);
    if (!event) return false;

    event.resolved = true;
    event.resolvedAt = new Date();
    event.resolvedBy = resolvedBy;

    this.saveEvents();
    return true;
  }

  /**
   * Get security metrics
   */
  getSecurityMetrics(): SecurityMetrics {
    const now = new Date();
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    
    const totalEvents = this.events.length;
    const criticalEvents = this.events.filter(e => e.severity === 'critical').length;
    const unResolvedEvents = this.events.filter(e => !e.resolved).length;
    const recentEvents = this.events.filter(e => e.timestamp >= last24Hours).length;

    // Calculate trust scores (simplified algorithm)
    const deviceTrustScore = this.calculateDeviceTrustScore();
    const keyHealthScore = this.calculateKeyHealthScore();

    return {
      totalEvents,
      criticalEvents,
      unResolvedEvents,
      recentEvents,
      deviceTrustScore,
      keyHealthScore
    };
  }

  /**
   * Subscribe to security events
   */
  addEventListener(listener: (event: SecurityEvent) => void): () => void {
    this.listeners.push(listener);
    return () => {
      const index = this.listeners.indexOf(listener);
      if (index > -1) {
        this.listeners.splice(index, 1);
      }
    };
  }

  /**
   * Export security logs
   */
  exportLogs(format: 'json' | 'csv' = 'json'): string {
    if (format === 'csv') {
      const headers = ['Timestamp', 'Event Type', 'Severity', 'Description', 'Device ID', 'Key ID', 'Resolved'];
      const rows = this.events.map(event => [
        event.timestamp.toISOString(),
        event.eventType,
        event.severity,
        event.description,
        event.deviceId || '',
        event.keyId || '',
        event.resolved ? 'Yes' : 'No'
      ]);
      
      return [headers, ...rows].map(row => row.join(',')).join('\n');
    }

    return JSON.stringify(this.events, null, 2);
  }

  /**
   * Clear old events
   */
  clearOldEvents(olderThanDays: number = 90): number {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    const initialCount = this.events.length;
    this.events = this.events.filter(event => event.timestamp >= cutoffDate);
    
    const removedCount = initialCount - this.events.length;
    this.saveEvents();
    
    return removedCount;
  }

  /**
   * Get event statistics by type
   */
  getEventStatistics(): Record<string, number> {
    const stats: Record<string, number> = {};
    
    for (const event of this.events) {
      stats[event.eventType] = (stats[event.eventType] || 0) + 1;
    }

    return stats;
  }

  /**
   * Check for security anomalies
   */
  detectAnomalies(): Array<{
    type: string;
    description: string;
    severity: SecurityEvent['severity'];
    recommendation: string;
  }> {
    const anomalies: Array<{
      type: string;
      description: string;
      severity: SecurityEvent['severity'];
      recommendation: string;
    }> = [];

    const now = new Date();
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const recentEvents = this.events.filter(e => e.timestamp >= last24Hours);

    // Check for excessive failed login attempts
    const failedLogins = recentEvents.filter(e => 
      e.eventType === 'login_attempt' && 
      e.metadata?.success === false
    ).length;

    if (failedLogins > 10) {
      anomalies.push({
        type: 'excessive_failed_logins',
        description: `${failedLogins} failed login attempts in the last 24 hours`,
        severity: 'high',
        recommendation: 'Consider enabling account lockout or additional security measures'
      });
    }

    // Check for multiple key rotations
    const keyRotations = recentEvents.filter(e => e.eventType === 'key_rotated').length;
    if (keyRotations > 5) {
      anomalies.push({
        type: 'excessive_key_rotations',
        description: `${keyRotations} key rotations in the last 24 hours`,
        severity: 'medium',
        recommendation: 'Verify if key rotations are intentional'
      });
    }

    // Check for unresolved critical events
    const unresolvedCritical = this.events.filter(e => 
      e.severity === 'critical' && !e.resolved
    ).length;

    if (unresolvedCritical > 0) {
      anomalies.push({
        type: 'unresolved_critical_events',
        description: `${unresolvedCritical} unresolved critical security events`,
        severity: 'critical',
        recommendation: 'Immediately review and resolve critical security events'
      });
    }

    return anomalies;
  }

  /**
   * Calculate device trust score
   */
  private calculateDeviceTrustScore(): number {
    const deviceEvents = this.events.filter(e => e.deviceId);
    const suspiciousEvents = deviceEvents.filter(e => 
      e.severity === 'high' || e.severity === 'critical'
    ).length;

    const totalDeviceEvents = deviceEvents.length;
    if (totalDeviceEvents === 0) return 100;

    const trustScore = Math.max(0, 100 - (suspiciousEvents / totalDeviceEvents) * 100);
    return Math.round(trustScore);
  }

  /**
   * Calculate key health score
   */
  private calculateKeyHealthScore(): number {
    const keyEvents = this.events.filter(e => e.keyId);
    const keyIssues = keyEvents.filter(e => 
      e.eventType === 'key_deleted' || 
      (e.severity === 'high' || e.severity === 'critical')
    ).length;

    const totalKeyEvents = keyEvents.length;
    if (totalKeyEvents === 0) return 100;

    const healthScore = Math.max(0, 100 - (keyIssues / totalKeyEvents) * 100);
    return Math.round(healthScore);
  }

  /**
   * Handle critical events
   */
  private handleCriticalEvent(event: SecurityEvent): void {
    // In a real application, this might send notifications, alerts, etc.
    console.warn('CRITICAL SECURITY EVENT:', event);
    
    // Auto-create incident response
    this.logEvent(
      'settings_changed',
      `Auto-response to critical event: ${event.id}`,
      'medium',
      { 
        originalEventId: event.id,
        responseType: 'auto_incident_creation'
      }
    );
  }

  /**
   * Notify event listeners
   */
  private notifyListeners(event: SecurityEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch (error) {
        console.error('Error notifying security event listener:', error);
      }
    }
  }

  /**
   * Save events to storage
   */
  private saveEvents(): void {
    try {
      localStorage.setItem('security_audit_log', JSON.stringify(this.events));
    } catch (error) {
      console.error('Failed to save security events:', error);
    }
  }

  /**
   * Load events from storage
   */
  private loadEvents(): void {
    try {
      const saved = localStorage.getItem('security_audit_log');
      if (saved) {
        this.events = JSON.parse(saved, (key, value) => {
          if (key === 'timestamp' || key === 'resolvedAt') {
            return new Date(value);
          }
          return value;
        });
      }
    } catch (error) {
      console.error('Failed to load security events:', error);
      this.events = [];
    }
  }
}