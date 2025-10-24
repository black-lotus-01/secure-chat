import { useState, useEffect } from "react";
import { Wifi, WifiOff, Users, Clock, CheckCircle, XCircle, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { connectionManager, type P2PConnection, type ConnectionState } from "@/lib/p2p/connection-manager";
import { cn } from "@/lib/utils";

interface ConnectionStatusProps {
  className?: string;
}

export function ConnectionStatus({ className }: ConnectionStatusProps) {
  const [connections, setConnections] = useState<P2PConnection[]>([]);
  const [totalConnections, setTotalConnections] = useState(0);

  useEffect(() => {
    // Initialize connection manager and set up listeners
    connectionManager.initialize({
      onConnectionStateChanged: (connection) => {
        updateConnectionsList();
      }
    });

    // Initial load
    updateConnectionsList();

    // Update connections periodically
    const interval = setInterval(updateConnectionsList, 5000);

    return () => {
      clearInterval(interval);
    };
  }, []);

  const updateConnectionsList = () => {
    const currentConnections = connectionManager.getConnections();
    setConnections(currentConnections);
    setTotalConnections(currentConnections.length);
  };

  const getConnectionIcon = (state: ConnectionState) => {
    switch (state) {
      case 'connected':
        return <CheckCircle className="h-4 w-4 text-green-500" />;
      case 'connecting':
        return <Clock className="h-4 w-4 text-yellow-500 animate-pulse" />;
      case 'failed':
        return <XCircle className="h-4 w-4 text-red-500" />;
      case 'disconnected':
        return <WifiOff className="h-4 w-4 text-gray-500" />;
      default:
        return <AlertCircle className="h-4 w-4 text-yellow-500" />;
    }
  };

  const getConnectionBadgeVariant = (state: ConnectionState) => {
    switch (state) {
      case 'connected':
        return 'default';
      case 'connecting':
        return 'secondary';
      case 'failed':
        return 'destructive';
      case 'disconnected':
        return 'outline';
      default:
        return 'secondary';
    }
  };

  const getConnectionProgress = (state: ConnectionState) => {
    switch (state) {
      case 'connected':
        return 100;
      case 'connecting':
        return 60;
      case 'pending':
        return 30;
      case 'failed':
      case 'disconnected':
        return 0;
      default:
        return 10;
    }
  };

  const formatDuration = (date: Date) => {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    
    if (diffMinutes < 1) {
      return 'Just now';
    } else if (diffMinutes < 60) {
      return `${diffMinutes}m`;
    } else {
      const diffHours = Math.floor(diffMinutes / 60);
      if (diffHours < 24) {
        return `${diffHours}h`;
      } else {
        const diffDays = Math.floor(diffHours / 24);
        return `${diffDays}d`;
      }
    }
  };

  const connectedCount = connections.filter(c => c.connectionState === 'connected').length;
  const connectingCount = connections.filter(c => c.connectionState === 'connecting').length;

  return (
    <div className={cn("space-y-4", className)}>
      {/* Overview */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5" />
            P2P Connections
          </CardTitle>
          <CardDescription>
            {totalConnections === 0
              ? 'No active connections'
              : `${connectedCount} connected, ${connectingCount} connecting`
            }
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">{connectedCount}</div>
              <div className="text-sm text-muted-foreground">Connected</div>
            </div>
            <div className="text-center">
              <div className="text-2xl font-bold text-yellow-600">{connectingCount}</div>
              <div className="text-sm text-muted-foreground">Connecting</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Connection Details */}
      {connections.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Active Connections</CardTitle>
            <CardDescription>
              Detailed status of all P2P connections
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {connections.map((connection) => (
                <div
                  key={connection.id}
                  className="p-4 border border-border rounded-lg space-y-3"
                >
                  {/* Connection Header */}
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {getConnectionIcon(connection.connectionState)}
                      <div>
                        <div className="font-medium">
                          Device {connection.responderDeviceId.slice(-8)}
                        </div>
                        <div className="text-sm text-muted-foreground">
                          {connection.connectionType} connection
                        </div>
                      </div>
                    </div>
                    
                    <Badge variant={getConnectionBadgeVariant(connection.connectionState)}>
                      {connection.connectionState}
                    </Badge>
                  </div>

                  {/* Connection Progress */}
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span>Connection Progress</span>
                      <span>{getConnectionProgress(connection.connectionState)}%</span>
                    </div>
                    <Progress 
                      value={getConnectionProgress(connection.connectionState)} 
                      className="h-2"
                    />
                  </div>

                  {/* Connection Info */}
                  <div className="grid grid-cols-2 gap-4 text-sm">
                    <div>
                      <div className="text-muted-foreground">Last Activity</div>
                      <div>{formatDuration(connection.lastActivity)}</div>
                    </div>
                    {connection.establishedAt && (
                      <div>
                        <div className="text-muted-foreground">Connected</div>
                        <div>{formatDuration(connection.establishedAt)}</div>
                      </div>
                    )}
                  </div>

                  {/* WebRTC Details */}
                  {connection.peerConnection && (
                    <div className="pt-2 border-t border-border text-xs text-muted-foreground">
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <span>WebRTC State: </span>
                          <span className="font-mono">
                            {connection.peerConnection.connectionState}
                          </span>
                        </div>
                        <div>
                          <span>ICE State: </span>
                          <span className="font-mono">
                            {connection.peerConnection.iceConnectionState}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* No Connections State */}
      {connections.length === 0 && (
        <Card>
          <CardContent className="text-center py-6">
            <WifiOff className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
            <h3 className="text-lg font-medium mb-2">No Active Connections</h3>
            <p className="text-muted-foreground">
              Start device discovery to find and connect to nearby devices
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}