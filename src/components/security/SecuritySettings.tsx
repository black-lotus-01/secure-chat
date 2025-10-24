import React, { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Progress } from '@/components/ui/progress';
import { ScrollArea } from '@/components/ui/scroll-area';
import { 
  Shield, 
  Smartphone, 
  AlertTriangle, 
  CheckCircle, 
  Clock, 
  Bell,
  Activity,
  Users,
  Key,
  FileArchive,
  Settings,
  Download,
  Trash2,
  Eye,
  EyeOff
} from 'lucide-react';
import { SecurityAuditLogger } from '@/lib/security/audit-logger';
import { DeviceVerificationManager } from '@/lib/security/device-verification';
import { SecurityNotificationManager } from '@/lib/security/notification-manager';
import { useToast } from '@/hooks/use-toast';

interface SecuritySettingsProps {
  auditLogger: SecurityAuditLogger;
  deviceManager: DeviceVerificationManager;
  notificationManager: SecurityNotificationManager;
}

export function SecuritySettings({ 
  auditLogger, 
  deviceManager, 
  notificationManager 
}: SecuritySettingsProps) {
  const [securityMetrics, setSecurityMetrics] = useState<any>(null);
  const [deviceStats, setDeviceStats] = useState<any>(null);
  const [notificationStats, setNotificationStats] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [preferences, setPreferences] = useState<any>(null);
  const [anomalies, setAnomalies] = useState<any[]>([]);
  const [showReadNotifications, setShowReadNotifications] = useState(false);
  const { toast } = useToast();

  const refreshData = useCallback(() => {
    setSecurityMetrics(auditLogger.getSecurityMetrics());
    setDeviceStats(deviceManager.getDeviceStatistics());
    setNotificationStats(notificationManager.getStatistics());
    setNotifications(notificationManager.getNotifications({ limit: 20 }));
    setPreferences(notificationManager.getPreferences());
    setAnomalies(auditLogger.detectAnomalies());
  }, [auditLogger, deviceManager, notificationManager]);

  useEffect(() => {
    refreshData();
    
    // Set up notification listener
    const unsubscribe = notificationManager.addEventListener(() => {
      refreshData();
    });

    return unsubscribe;
  }, [refreshData, notificationManager]);

  const handlePreferenceChange = useCallback((key: string, value: boolean) => {
    notificationManager.updatePreferences({ [key]: value });
    setPreferences(notificationManager.getPreferences());
    toast({
      title: "Preferences Updated",
      description: "Notification preferences have been saved",
    });
  }, [notificationManager, toast]);

  const markAllNotificationsRead = useCallback(() => {
    const count = notificationManager.markAllAsRead();
    refreshData();
    toast({
      title: "Notifications Marked as Read",
      description: `${count} notifications marked as read`,
    });
  }, [notificationManager, refreshData, toast]);

  const exportSecurityLog = useCallback(() => {
    const logData = auditLogger.exportLogs('csv');
    const blob = new Blob([logData], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `security-log-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    
    toast({
      title: "Security Log Exported",
      description: "Security audit log has been downloaded",
    });
  }, [auditLogger, toast]);

  const clearOldNotifications = useCallback(() => {
    const count = notificationManager.clearAllNotifications();
    refreshData();
    toast({
      title: "Notifications Cleared",
      description: `${count} notifications removed`,
    });
  }, [notificationManager, refreshData, toast]);

  if (!securityMetrics || !deviceStats || !notificationStats || !preferences) {
    return <div>Loading security settings...</div>;
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-5 w-5" />
            Security Settings
          </CardTitle>
          <CardDescription>
            Manage security preferences, audit logs, and device verification
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Security Overview */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center space-x-2">
              <Shield className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">Device Trust</span>
            </div>
            <div className="mt-2">
              <div className="text-2xl font-bold">{securityMetrics.deviceTrustScore}%</div>
              <Progress value={securityMetrics.deviceTrustScore} className="mt-2" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center space-x-2">
              <Key className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">Key Health</span>
            </div>
            <div className="mt-2">
              <div className="text-2xl font-bold">{securityMetrics.keyHealthScore}%</div>
              <Progress value={securityMetrics.keyHealthScore} className="mt-2" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center space-x-2">
              <Users className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">Devices</span>
            </div>
            <div className="mt-2">
              <div className="text-2xl font-bold">{deviceStats.verified}/{deviceStats.total}</div>
              <p className="text-xs text-muted-foreground">Verified devices</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center space-x-2">
              <Bell className="h-4 w-4 text-primary" />
              <span className="text-sm font-medium">Alerts</span>
            </div>
            <div className="mt-2">
              <div className="text-2xl font-bold">{notificationStats.unread}</div>
              <p className="text-xs text-muted-foreground">Unread notifications</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Security Anomalies */}
      {anomalies.length > 0 && (
        <Alert>
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>
            <div className="space-y-2">
              <p className="font-semibold">Security anomalies detected:</p>
              {anomalies.map((anomaly, index) => (
                <div key={index} className="text-sm">
                  <Badge variant={anomaly.severity === 'critical' ? 'destructive' : 'secondary'}>
                    {anomaly.type.replace('_', ' ')}
                  </Badge>
                  <span className="ml-2">{anomaly.description}</span>
                </div>
              ))}
            </div>
          </AlertDescription>
        </Alert>
      )}

      <Tabs defaultValue="notifications" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="notifications">Notifications</TabsTrigger>
          <TabsTrigger value="devices">Devices</TabsTrigger>
          <TabsTrigger value="audit">Audit Log</TabsTrigger>
          <TabsTrigger value="preferences">Preferences</TabsTrigger>
        </TabsList>

        <TabsContent value="notifications" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Bell className="h-4 w-4" />
                  Security Notifications
                </CardTitle>
                <div className="flex space-x-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowReadNotifications(!showReadNotifications)}
                  >
                    {showReadNotifications ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    {showReadNotifications ? 'Hide Read' : 'Show All'}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={markAllNotificationsRead}
                    disabled={notificationStats.unread === 0}
                  >
                    <CheckCircle className="h-4 w-4 mr-2" />
                    Mark All Read
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearOldNotifications}
                  >
                    <Trash2 className="h-4 w-4 mr-2" />
                    Clear All
                  </Button>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-80">
                <div className="space-y-3">
                  {notifications
                    .filter(n => showReadNotifications || !n.read)
                    .map((notification) => (
                    <div
                      key={notification.id}
                      className={`p-3 rounded-lg border ${
                        !notification.read ? 'bg-accent/50' : 'bg-background'
                      }`}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{notification.title}</span>
                            {!notification.read && (
                              <Badge variant="secondary" className="text-xs">New</Badge>
                            )}
                            {notification.actionRequired && (
                              <Badge variant="destructive" className="text-xs">Action Required</Badge>
                            )}
                          </div>
                          <p className="text-sm text-muted-foreground mt-1">
                            {notification.message}
                          </p>
                          <div className="flex items-center gap-2 mt-2">
                            <Badge variant="outline" className="text-xs">
                              {notification.type.replace('_', ' ')}
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                              {notification.timestamp.toLocaleString()}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {notification.severity === 'error' && (
                            <AlertTriangle className="h-4 w-4 text-destructive" />
                          )}
                          {notification.severity === 'warning' && (
                            <AlertTriangle className="h-4 w-4 text-warning" />
                          )}
                          {notification.severity === 'info' && (
                            <CheckCircle className="h-4 w-4 text-primary" />
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                  {notifications.filter(n => showReadNotifications || !n.read).length === 0 && (
                    <div className="text-center py-8 text-muted-foreground">
                      {showReadNotifications ? 'No notifications' : 'No unread notifications'}
                    </div>
                  )}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="devices" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Smartphone className="h-4 w-4" />
                Device Management
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Total Devices</Label>
                  <div className="text-2xl font-bold">{deviceStats.total}</div>
                </div>
                <div className="space-y-2">
                  <Label>Verified Devices</Label>
                  <div className="text-2xl font-bold text-green-600">{deviceStats.verified}</div>
                </div>
                <div className="space-y-2">
                  <Label>Trusted Devices</Label>
                  <div className="text-2xl font-bold text-blue-600">{deviceStats.trusted}</div>
                </div>
                <div className="space-y-2">
                  <Label>Online Devices</Label>
                  <div className="text-2xl font-bold text-green-500">{deviceStats.online}</div>
                </div>
              </div>

              <div className="mt-6">
                <Label>Device Types</Label>
                <div className="grid gap-2 mt-2">
                  {Object.entries(deviceStats.byType).map(([type, count]) => (
                    <div key={type} className="flex justify-between items-center">
                      <span className="capitalize">{type}</span>
                      <Badge variant="outline">{count as number}</Badge>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit" className="space-y-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Activity className="h-4 w-4" />
                  Security Audit Log
                </CardTitle>
                <Button onClick={exportSecurityLog} variant="outline" size="sm">
                  <Download className="h-4 w-4 mr-2" />
                  Export Log
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-3 mb-6">
                <div className="text-center">
                  <div className="text-2xl font-bold">{securityMetrics.totalEvents}</div>
                  <p className="text-sm text-muted-foreground">Total Events</p>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-red-600">{securityMetrics.criticalEvents}</div>
                  <p className="text-sm text-muted-foreground">Critical Events</p>
                </div>
                <div className="text-center">
                  <div className="text-2xl font-bold text-yellow-600">{securityMetrics.unResolvedEvents}</div>
                  <p className="text-sm text-muted-foreground">Unresolved</p>
                </div>
              </div>

              <ScrollArea className="h-60">
                <div className="space-y-2">
                  {auditLogger.getEvents({ limit: 20 }).map((event) => (
                    <div key={event.id} className="flex items-center justify-between p-2 rounded border">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <Badge variant={
                            event.severity === 'critical' ? 'destructive' :
                            event.severity === 'high' ? 'secondary' : 'outline'
                          }>
                            {event.severity}
                          </Badge>
                          <span className="text-sm font-medium">{event.eventType.replace('_', ' ')}</span>
                        </div>
                        <p className="text-sm text-muted-foreground">{event.description}</p>
                      </div>
                      <div className="text-right">
                        <div className="text-xs text-muted-foreground">
                          {event.timestamp.toLocaleString()}
                        </div>
                        {event.resolved && (
                          <Badge variant="outline" className="text-xs mt-1">Resolved</Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preferences" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Settings className="h-4 w-4" />
                Notification Preferences
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {Object.entries(preferences).map(([key, value]) => (
                <div key={key} className="flex items-center justify-between">
                  <div>
                    <Label htmlFor={key} className="capitalize">
                      {key.replace(/([A-Z])/g, ' $1').toLowerCase()}
                    </Label>
                    <p className="text-sm text-muted-foreground">
                      Receive notifications for {key.replace(/([A-Z])/g, ' $1').toLowerCase()}
                    </p>
                  </div>
                  <Switch
                    id={key}
                    checked={value as boolean}
                    onCheckedChange={(checked) => handlePreferenceChange(key, checked)}
                  />
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}