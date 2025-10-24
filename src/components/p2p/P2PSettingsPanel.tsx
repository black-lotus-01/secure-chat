import { useState, useEffect } from "react";
import { Settings, Wifi, Globe, Shield, Info, Power, PowerOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { deviceDiscoveryManager } from "@/lib/p2p/device-discovery";
import { connectionManager } from "@/lib/p2p/connection-manager";
import { identityManager } from "@/lib/identity/identity-manager";
import { cn } from "@/lib/utils";

interface P2PSettingsPanelProps {
  className?: string;
}

export function P2PSettingsPanel({ className }: P2PSettingsPanelProps) {
  const [isDiscoveryActive, setIsDiscoveryActive] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<{
    deviceId: string;
    deviceName: string;
    publicKey: string;
  } | null>(null);
  const [connectionCount, setConnectionCount] = useState(0);

  useEffect(() => {
    // Load device information
    const identity = identityManager.getCurrentIdentity();
    if (identity) {
      setDeviceInfo({
        deviceId: identity.id,
        deviceName: `SecureChat-${identity.id.slice(-8)}`,
        publicKey: identity.ed25519KeyPair.publicKey
      });
    }

    // Update connection count periodically
    const updateStats = () => {
      const connections = connectionManager.getConnections();
      setConnectionCount(connections.filter(c => c.connectionState === 'connected').length);
    };

    updateStats();
    const interval = setInterval(updateStats, 5000);

    return () => clearInterval(interval);
  }, []);

  const handleToggleDiscovery = async () => {
    try {
      if (isDiscoveryActive) {
        await deviceDiscoveryManager.stopDiscovery();
        setIsDiscoveryActive(false);
      } else {
        await deviceDiscoveryManager.startDiscovery();
        setIsDiscoveryActive(true);
      }
    } catch (error) {
      console.error('Failed to toggle discovery:', error);
    }
  };

  const handleDisconnectAll = async () => {
    try {
      const connections = connectionManager.getConnections();
      await Promise.all(
        connections.map(connection => 
          connectionManager.disconnect(
            connection.responderDeviceId === deviceInfo?.deviceId 
              ? connection.initiatorDeviceId 
              : connection.responderDeviceId
          )
        )
      );
    } catch (error) {
      console.error('Failed to disconnect all:', error);
    }
  };

  return (
    <div className={cn("space-y-6", className)}>
      {/* Header */}
      <div className="flex items-center gap-2">
        <Settings className="h-5 w-5" />
        <h2 className="text-xl font-semibold">P2P Network Settings</h2>
      </div>

      {/* Device Information */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Shield className="h-4 w-4" />
            Device Identity
          </CardTitle>
          <CardDescription>
            Your device information for P2P connections
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {deviceInfo && (
            <>
              <div className="space-y-2">
                <Label className="text-sm font-medium">Device Name</Label>
                <div className="p-2 bg-muted rounded-md font-mono text-sm">
                  {deviceInfo.deviceName}
                </div>
              </div>
              
              <div className="space-y-2">
                <Label className="text-sm font-medium">Device ID</Label>
                <div className="p-2 bg-muted rounded-md font-mono text-xs break-all">
                  {deviceInfo.deviceId}
                </div>
              </div>
              
              <div className="space-y-2">
                <Label className="text-sm font-medium">Public Key (Ed25519)</Label>
                <div className="p-2 bg-muted rounded-md font-mono text-xs break-all">
                  {deviceInfo.publicKey.slice(0, 32)}...
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Discovery Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wifi className="h-4 w-4" />
            Device Discovery
          </CardTitle>
          <CardDescription>
            Control how your device is discovered by others
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <Label htmlFor="discovery-toggle">Enable Discovery</Label>
              <p className="text-sm text-muted-foreground">
                Allow other devices to find and connect to this device
              </p>
            </div>
            <div className="flex items-center gap-2">
              {isDiscoveryActive && (
                <Badge variant="secondary" className="text-xs">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse mr-1" />
                  Broadcasting
                </Badge>
              )}
              <Switch
                id="discovery-toggle"
                checked={isDiscoveryActive}
                onCheckedChange={handleToggleDiscovery}
              />
            </div>
          </div>

          <Separator />

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <div className="text-muted-foreground">Discovery Status</div>
              <div className="flex items-center gap-2 mt-1">
                {isDiscoveryActive ? (
                  <>
                    <Power className="h-4 w-4 text-green-500" />
                    <span className="text-green-600 font-medium">Active</span>
                  </>
                ) : (
                  <>
                    <PowerOff className="h-4 w-4 text-gray-500" />
                    <span className="text-gray-600">Inactive</span>
                  </>
                )}
              </div>
            </div>
            
            <div>
              <div className="text-muted-foreground">Active Connections</div>
              <div className="text-lg font-semibold mt-1">{connectionCount}</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Network Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Globe className="h-4 w-4" />
            Network Configuration
          </CardTitle>
          <CardDescription>
            P2P network and connectivity settings
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Connection Type</span>
              <Badge variant="outline">WebRTC Direct</Badge>
            </div>
            
            <div className="flex justify-between">
              <span className="text-muted-foreground">STUN Servers</span>
              <span>Google STUN</span>
            </div>
            
            <div className="flex justify-between">
              <span className="text-muted-foreground">Default Port</span>
              <span className="font-mono">8080</span>
            </div>
            
            <div className="flex justify-between">
              <span className="text-muted-foreground">Encryption</span>
              <Badge variant="secondary">E2E Enabled</Badge>
            </div>
          </div>

          <Separator />

          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDisconnectAll}
              disabled={connectionCount === 0}
              className="flex-1"
            >
              Disconnect All
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Information */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Info className="h-4 w-4" />
            About P2P Network
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>
            This SecureChat instance uses WebRTC for direct peer-to-peer connections
            with end-to-end encryption powered by the Double Ratchet algorithm.
          </p>
          
          <ul className="space-y-1 ml-4">
            <li>• Direct device-to-device messaging</li>
            <li>• No data passes through servers</li>
            <li>• Perfect forward secrecy</li>
            <li>• Local network discovery via mDNS-style broadcasting</li>
          </ul>
          
          <p className="text-xs pt-2 border-t border-border">
            Network discovery requires devices to be on the same local network.
            Messages are encrypted before transmission and can only be decrypted
            by the intended recipient device.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}