import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { 
  Shield, 
  Activity, 
  Clock, 
  Package, 
  Eye, 
  Settings,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Wifi,
  WifiOff
} from 'lucide-react';
import { privacyManager } from '@/lib/messaging/privacy-manager';
import { offlineMessageManager } from '@/lib/messaging/offline-message-manager';
import { PrivacySettings } from './PrivacySettings';

interface PrivacyDashboardProps {
  className?: string;
}

interface PrivacyMetrics {
  privacyScore: number;
  messagesProtected: number;
  threatsMitigated: number;
  dataLeakage: 'low' | 'medium' | 'high';
  encryptionStrength: number;
  anonymityLevel: number;
}

export function PrivacyDashboard({ className }: PrivacyDashboardProps) {
  const [metrics, setMetrics] = useState<PrivacyMetrics>({
    privacyScore: 85,
    messagesProtected: 0,
    threatsMitigated: 0,
    dataLeakage: 'low',
    encryptionStrength: 95,
    anonymityLevel: 78
  });
  
  const [connectionStatus, setConnectionStatus] = useState({
    isOnline: offlineMessageManager.isConnected(),
    queuedMessages: offlineMessageManager.getQueuedMessageCount()
  });
  
  const [statistics, setStatistics] = useState(privacyManager.getStatistics());
  const [settings, setSettings] = useState(privacyManager.getSettings());
  const [showSettings, setShowSettings] = useState(false);

  useEffect(() => {
    const updateMetrics = () => {
      const stats = privacyManager.getStatistics();
      setStatistics(stats);
      
      const status = {
        isOnline: offlineMessageManager.isConnected(),
        queuedMessages: offlineMessageManager.getQueuedMessageCount()
      };
      setConnectionStatus(status);
      
      // Calculate privacy score based on enabled features
      const currentSettings = privacyManager.getSettings();
      let score = 0;
      
      if (currentSettings.messagePadding.enabled) score += 20;
      if (currentSettings.trafficAnalysisProtection.enabled) score += 25;
      if (currentSettings.trafficAnalysisProtection.dummyMessages) score += 15;
      if (currentSettings.trafficAnalysisProtection.batchMessages) score += 10;
      if (currentSettings.metadataMinimization.enabled) score += 20;
      if (currentSettings.routing.useRandomDelays) score += 10;
      
      setMetrics(prev => ({
        ...prev,
        privacyScore: score,
        messagesProtected: stats.messagesPadded + stats.batchesSent,
        threatsMitigated: stats.dummyMessagesSent,
        dataLeakage: score >= 80 ? 'low' : score >= 60 ? 'medium' : 'high'
      }));
    };

    updateMetrics();
    const interval = setInterval(updateMetrics, 5000);
    return () => clearInterval(interval);
  }, []);

  const getPrivacyScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-600';
    if (score >= 60) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getDataLeakageBadge = (level: string) => {
    const colors = {
      low: 'bg-green-500/10 text-green-700 border-green-500/20',
      medium: 'bg-yellow-500/10 text-yellow-700 border-yellow-500/20',
      high: 'bg-red-500/10 text-red-700 border-red-500/20'
    };
    return colors[level as keyof typeof colors];
  };

  if (showSettings) {
    return (
      <div className={className}>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold">Privacy Settings</h2>
          <Button variant="outline" onClick={() => setShowSettings(false)}>
            Back to Dashboard
          </Button>
        </div>
        <PrivacySettings />
      </div>
    );
  }

  return (
    <div className={className}>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Shield className="h-6 w-6" />
            Privacy Dashboard
          </h2>
          <p className="text-muted-foreground">
            Monitor and configure your privacy protections
          </p>
        </div>
        <Button onClick={() => setShowSettings(true)}>
          <Settings className="h-4 w-4 mr-2" />
          Configure Settings
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {/* Privacy Score */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Privacy Score</p>
                <p className={`text-2xl font-bold ${getPrivacyScoreColor(metrics.privacyScore)}`}>
                  {metrics.privacyScore}%
                </p>
              </div>
              <Shield className={`h-8 w-8 ${getPrivacyScoreColor(metrics.privacyScore)}`} />
            </div>
            <Progress value={metrics.privacyScore} className="mt-3" />
          </CardContent>
        </Card>

        {/* Connection Status */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Connection</p>
                <p className="text-2xl font-bold flex items-center gap-2">
                  {connectionStatus.isOnline ? (
                    <>
                      <Wifi className="h-5 w-5 text-green-600" />
                      Online
                    </>
                  ) : (
                    <>
                      <WifiOff className="h-5 w-5 text-red-600" />
                      Offline
                    </>
                  )}
                </p>
              </div>
            </div>
            {connectionStatus.queuedMessages > 0 && (
              <p className="text-sm text-muted-foreground mt-2">
                {connectionStatus.queuedMessages} queued messages
              </p>
            )}
          </CardContent>
        </Card>

        {/* Messages Protected */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Protected Messages</p>
                <p className="text-2xl font-bold text-primary">
                  {metrics.messagesProtected}
                </p>
              </div>
              <Package className="h-8 w-8 text-primary" />
            </div>
          </CardContent>
        </Card>

        {/* Data Leakage */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-muted-foreground">Data Leakage</p>
                <Badge className={getDataLeakageBadge(metrics.dataLeakage)}>
                  {metrics.dataLeakage.toUpperCase()}
                </Badge>
              </div>
              <Eye className="h-8 w-8 text-muted-foreground" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Privacy Features Status */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5" />
              Active Privacy Features
            </CardTitle>
            <CardDescription>
              Current privacy protection status
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="h-4 w-4" />
                <span className="text-sm">Message Padding</span>
              </div>
              <Badge variant={settings.messagePadding.enabled ? "default" : "secondary"}>
                {settings.messagePadding.enabled ? "Active" : "Disabled"}
              </Badge>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4" />
                <span className="text-sm">Traffic Analysis Protection</span>
              </div>
              <Badge variant={settings.trafficAnalysisProtection.enabled ? "default" : "secondary"}>
                {settings.trafficAnalysisProtection.enabled ? "Active" : "Disabled"}
              </Badge>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Eye className="h-4 w-4" />
                <span className="text-sm">Metadata Minimization</span>
              </div>
              <Badge variant={settings.metadataMinimization.enabled ? "default" : "secondary"}>
                {settings.metadataMinimization.enabled ? "Active" : "Disabled"}
              </Badge>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4" />
                <span className="text-sm">Random Delays</span>
              </div>
              <Badge variant={settings.routing.useRandomDelays ? "default" : "secondary"}>
                {settings.routing.useRandomDelays ? "Active" : "Disabled"}
              </Badge>
            </div>
          </CardContent>
        </Card>

        {/* Privacy Statistics */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-5 w-5" />
              Privacy Statistics
            </CardTitle>
            <CardDescription>
              Real-time privacy metrics
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Messages Padded:</span>
                <span className="font-medium">{statistics.messagesPadded}</span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Batches Sent:</span>
                <span className="font-medium">{statistics.batchesSent}</span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Dummy Messages:</span>
                <span className="font-medium">{statistics.dummyMessagesSent}</span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Avg Batch Size:</span>
                <span className="font-medium">
                  {statistics.averageBatchSize.toFixed(1)}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <span className="text-sm text-muted-foreground">Avg Padding:</span>
                <span className="font-medium">
                  {statistics.averagePaddingSize} bytes
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Privacy Recommendations */}
      <Card className="mt-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5" />
            Privacy Recommendations
          </CardTitle>
          <CardDescription>
            Suggestions to improve your privacy protection
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {metrics.privacyScore < 80 && (
              <div className="flex items-start gap-3 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg">
                <AlertTriangle className="h-5 w-5 text-yellow-600 mt-0.5" />
                <div>
                  <p className="font-medium text-yellow-800">Privacy Score Below Optimal</p>
                  <p className="text-sm text-yellow-700">
                    Enable more privacy features to improve your protection against surveillance.
                  </p>
                </div>
              </div>
            )}

            {!settings.trafficAnalysisProtection.dummyMessages && (
              <div className="flex items-start gap-3 p-3 bg-blue-500/10 border border-blue-500/20 rounded-lg">
                <Activity className="h-5 w-5 text-blue-600 mt-0.5" />
                <div>
                  <p className="font-medium text-blue-800">Enable Dummy Messages</p>
                  <p className="text-sm text-blue-700">
                    Dummy messages help hide when you're actually communicating.
                  </p>
                </div>
              </div>
            )}

            {!settings.messagePadding.enabled && (
              <div className="flex items-start gap-3 p-3 bg-green-500/10 border border-green-500/20 rounded-lg">
                <Package className="h-5 w-5 text-green-600 mt-0.5" />
                <div>
                  <p className="font-medium text-green-800">Enable Message Padding</p>
                  <p className="text-sm text-green-700">
                    Message padding prevents analysis of message lengths.
                  </p>
                </div>
              </div>
            )}

            {metrics.privacyScore >= 90 && (
              <div className="flex items-start gap-3 p-3 bg-green-500/10 border border-green-500/20 rounded-lg">
                <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5" />
                <div>
                  <p className="font-medium text-green-800">Excellent Privacy Protection</p>
                  <p className="text-sm text-green-700">
                    Your privacy settings provide strong protection against surveillance.
                  </p>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}