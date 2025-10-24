import { useState, useEffect } from "react";
import { Wifi, WifiOff, Smartphone, Monitor, Tablet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { deviceDiscoveryManager, type DiscoveredDevice } from "@/lib/p2p/device-discovery";
import { connectionManager } from "@/lib/p2p/connection-manager";
import { cn } from "@/lib/utils";

interface DeviceDiscoveryProps {
  onDeviceConnect?: (device: DiscoveredDevice) => void;
  className?: string;
}

export function DeviceDiscovery({ onDeviceConnect, className }: DeviceDiscoveryProps) {
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoveredDevices, setDiscoveredDevices] = useState<DiscoveredDevice[]>([]);
  const [connectingDevices, setConnectingDevices] = useState<Set<string>>(new Set());

  useEffect(() => {
    // Initialize connection manager
    connectionManager.initialize({
      onConnectionStateChanged: (connection) => {
        console.log('Connection state changed:', connection.connectionState);
        
        // Update connecting state
        if (connection.connectionState === 'connected' || connection.connectionState === 'failed') {
          setConnectingDevices(prev => {
            const updated = new Set(prev);
            updated.delete(connection.responderDeviceId);
            updated.delete(connection.initiatorDeviceId);
            return updated;
          });
        }
      },
      onMessageReceived: (deviceId, message) => {
        console.log('Message received from device:', deviceId, message);
        // Handle received messages here
      }
    });
  }, []);

  const handleStartDiscovery = async () => {
    try {
      setIsDiscovering(true);
      await deviceDiscoveryManager.startDiscovery((devices) => {
        setDiscoveredDevices(devices);
      });
    } catch (error) {
      console.error('Failed to start discovery:', error);
      setIsDiscovering(false);
    }
  };

  const handleStopDiscovery = async () => {
    try {
      await deviceDiscoveryManager.stopDiscovery();
      setIsDiscovering(false);
      setDiscoveredDevices([]);
    } catch (error) {
      console.error('Failed to stop discovery:', error);
    }
  };

  const handleConnectToDevice = async (device: DiscoveredDevice) => {
    try {
      setConnectingDevices(prev => new Set(prev).add(device.deviceId));
      
      await connectionManager.connectToDevice(device);
      
      if (onDeviceConnect) {
        onDeviceConnect(device);
      }
    } catch (error) {
      console.error('Failed to connect to device:', error);
      setConnectingDevices(prev => {
        const updated = new Set(prev);
        updated.delete(device.deviceId);
        return updated;
      });
    }
  };

  const getDeviceIcon = (device: DiscoveredDevice) => {
    // Simple device type detection based on device name
    const name = device.deviceName.toLowerCase();
    if (name.includes('phone') || name.includes('mobile')) {
      return <Smartphone className="h-5 w-5" />;
    } else if (name.includes('tablet') || name.includes('ipad')) {
      return <Tablet className="h-5 w-5" />;
    } else {
      return <Monitor className="h-5 w-5" />;
    }
  };

  const getStatusColor = (device: DiscoveredDevice) => {
    switch (device.status) {
      case 'online':
        return 'bg-green-500';
      case 'away':
        return 'bg-yellow-500';
      case 'offline':
        return 'bg-gray-500';
      default:
        return 'bg-gray-500';
    }
  };

  const getLastSeenText = (device: DiscoveredDevice) => {
    const now = new Date();
    const diffMs = now.getTime() - device.lastSeen.getTime();
    const diffMinutes = Math.floor(diffMs / (1000 * 60));
    
    if (diffMinutes < 1) {
      return 'Just now';
    } else if (diffMinutes < 60) {
      return `${diffMinutes}m ago`;
    } else {
      const diffHours = Math.floor(diffMinutes / 60);
      return `${diffHours}h ago`;
    }
  };

  return (
    <div className={cn("space-y-4", className)}>
      {/* Discovery Control */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {isDiscovering ? (
              <Wifi className="h-5 w-5 text-primary animate-pulse" />
            ) : (
              <WifiOff className="h-5 w-5 text-muted-foreground" />
            )}
            Device Discovery
          </CardTitle>
          <CardDescription>
            {isDiscovering
              ? 'Scanning for nearby devices...'
              : 'Start discovery to find devices on your local network'
            }
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            {!isDiscovering ? (
              <Button onClick={handleStartDiscovery} className="flex-1">
                Start Discovery
              </Button>
            ) : (
              <Button onClick={handleStopDiscovery} variant="outline" className="flex-1">
                Stop Discovery
              </Button>
            )}
          </div>
          
          {isDiscovering && (
            <div className="mt-4 p-3 bg-muted/50 rounded-lg">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <div className="w-2 h-2 bg-primary rounded-full animate-pulse" />
                Broadcasting device information and scanning for peers...
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Discovered Devices */}
      {isDiscovering && (
        <Card>
          <CardHeader>
            <CardTitle>Discovered Devices ({discoveredDevices.length})</CardTitle>
            <CardDescription>
              Devices found on your local network
            </CardDescription>
          </CardHeader>
          <CardContent>
            {discoveredDevices.length === 0 ? (
              <div className="text-center py-6 text-muted-foreground">
                <Wifi className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <p>No devices found yet...</p>
                <p className="text-sm">Make sure other devices are running SecureChat with discovery enabled</p>
              </div>
            ) : (
              <div className="space-y-3">
                {discoveredDevices.map((device) => {
                  const isConnecting = connectingDevices.has(device.deviceId);
                  const existingConnection = connectionManager.getConnection(device.deviceId);
                  const isConnected = existingConnection?.connectionState === 'connected';
                  
                  return (
                    <div
                      key={device.deviceId}
                      className="flex items-center justify-between p-3 border border-border rounded-lg hover:bg-muted/50 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative">
                          {getDeviceIcon(device)}
                          <div
                            className={cn(
                              "absolute -bottom-1 -right-1 w-3 h-3 rounded-full border-2 border-background",
                              getStatusColor(device)
                            )}
                          />
                        </div>
                        
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-medium">{device.deviceName}</span>
                            {isConnected && (
                              <Badge variant="secondary" className="text-xs">
                                Connected
                              </Badge>
                            )}
                          </div>
                          <div className="text-sm text-muted-foreground">
                            {device.localIp && (
                              <span>{device.localIp} • </span>
                            )}
                            <span>{getLastSeenText(device)}</span>
                          </div>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        {isConnected ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => connectionManager.disconnect(device.deviceId)}
                          >
                            Disconnect
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => handleConnectToDevice(device)}
                            disabled={isConnecting}
                          >
                            {isConnecting ? 'Connecting...' : 'Connect'}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}