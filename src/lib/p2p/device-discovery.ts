import { supabase } from "@/integrations/supabase/client";
import { identityManager } from "@/lib/identity/identity-manager";
import { generateId } from "@/lib/utils/id";

export interface DiscoveredDevice {
  id: string;
  deviceId: string;
  deviceName: string;
  publicKey: string;
  localIp?: string;
  port?: number;
  status: 'online' | 'offline' | 'away';
  lastSeen: Date;
}

export interface DiscoverySession {
  id: string;
  deviceId: string;
  sessionToken: string;
  broadcastData: {
    deviceName: string;
    publicKey: string;
    capabilities: string[];
    version: string;
  };
  expiresAt: Date;
}

class DeviceDiscoveryManager {
  private discoveryInterval: NodeJS.Timeout | null = null;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private currentSession: DiscoverySession | null = null;
  private onDevicesUpdated: ((devices: DiscoveredDevice[]) => void) | null = null;

  /**
   * Start device discovery - begins broadcasting this device and listening for others
   */
  async startDiscovery(onDevicesUpdated?: (devices: DiscoveredDevice[]) => void): Promise<void> {
    try {
      const identity = identityManager.getCurrentIdentity();
      if (!identity) {
        throw new Error('No identity available for device discovery');
      }

      this.onDevicesUpdated = onDevicesUpdated || null;

      // Register this device in the discovery system
      await this.registerDevice();
      
      // Create discovery session
      await this.createDiscoverySession();

      // Start periodic discovery updates
      this.discoveryInterval = setInterval(() => {
        this.performDiscovery();
      }, 5000); // Check for devices every 5 seconds

      // Start heartbeat to keep device online
      this.heartbeatInterval = setInterval(() => {
        this.sendHeartbeat();
      }, 10000); // Heartbeat every 10 seconds

      console.log('Device discovery started');
      
      // Perform initial discovery
      await this.performDiscovery();
    } catch (error) {
      console.error('Failed to start device discovery:', error);
      throw error;
    }
  }

  /**
   * Stop device discovery
   */
  async stopDiscovery(): Promise<void> {
    try {
      if (this.discoveryInterval) {
        clearInterval(this.discoveryInterval);
        this.discoveryInterval = null;
      }

      if (this.heartbeatInterval) {
        clearInterval(this.heartbeatInterval);
        this.heartbeatInterval = null;
      }

      // Mark device as offline
      const identity = identityManager.getCurrentIdentity();
      if (identity) {
        await supabase
          .from('devices')
          .update({ 
            status: 'offline',
            last_seen: new Date().toISOString()
          })
          .eq('device_id', identity.id);
      }

      // Clean up discovery session
      if (this.currentSession) {
        await supabase
          .from('discovery_sessions')
          .delete()
          .eq('id', this.currentSession.id);
        
        this.currentSession = null;
      }

      console.log('Device discovery stopped');
    } catch (error) {
      console.error('Failed to stop device discovery:', error);
    }
  }

  /**
   * Get list of currently discovered devices
   */
  async getDiscoveredDevices(): Promise<DiscoveredDevice[]> {
    try {
      const identity = identityManager.getCurrentIdentity();
      if (!identity) return [];

      const { data, error } = await supabase
        .from('devices')
        .select('*')
        .neq('device_id', identity.id) // Exclude self
        .eq('status', 'online')
        .order('last_seen', { ascending: false });

      if (error) throw error;

      return data.map(device => ({
        id: device.id,
        deviceId: device.device_id,
        deviceName: device.device_name,
        publicKey: device.public_key,
        localIp: device.local_ip,
        port: device.port,
        status: device.status as 'online' | 'offline' | 'away',
        lastSeen: new Date(device.last_seen)
      }));
    } catch (error) {
      console.error('Failed to get discovered devices:', error);
      return [];
    }
  }

  /**
   * Register this device in the discovery system
   */
  private async registerDevice(): Promise<void> {
    try {
      const identity = identityManager.getCurrentIdentity();
      if (!identity) throw new Error('No identity available');

      // Get local IP (simplified - would need more robust detection in real implementation)
      const localIp = await this.getLocalIpAddress();
      
      const deviceData = {
        device_id: identity.id,
        device_name: this.getDeviceName(),
        public_key: identity.ed25519KeyPair.publicKey,
        local_ip: localIp,
        port: 8080, // Default P2P port
        status: 'online',
        last_seen: new Date().toISOString()
      };

      // Insert or update device record
      const { error } = await supabase
        .from('devices')
        .upsert(deviceData, {
          onConflict: 'device_id'
        });

      if (error) throw error;

      console.log('Device registered for discovery:', deviceData.device_name);
    } catch (error) {
      console.error('Failed to register device:', error);
      throw error;
    }
  }

  /**
   * Create a discovery session for broadcasting device info
   */
  private async createDiscoverySession(): Promise<void> {
    try {
      const identity = identityManager.getCurrentIdentity();
      if (!identity) throw new Error('No identity available');

      const sessionToken = generateId();
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 1); // Session expires in 1 hour

      const broadcastData = {
        deviceName: this.getDeviceName(),
        publicKey: identity.ed25519KeyPair.publicKey,
        capabilities: ['messaging', 'file-transfer', 'voice-call'],
        version: '1.0.0'
      };

      const sessionData = {
        device_id: identity.id,
        session_token: sessionToken,
        broadcast_data: broadcastData,
        expires_at: expiresAt.toISOString()
      };

      const { data, error } = await supabase
        .from('discovery_sessions')
        .insert(sessionData)
        .select()
        .single();

      if (error) throw error;

      this.currentSession = {
        id: data.id,
        deviceId: data.device_id,
        sessionToken: data.session_token,
        broadcastData: data.broadcast_data as {
          deviceName: string;
          publicKey: string;
          capabilities: string[];
          version: string;
        },
        expiresAt: new Date(data.expires_at)
      };

      console.log('Discovery session created:', sessionToken);
    } catch (error) {
      console.error('Failed to create discovery session:', error);
      throw error;
    }
  }

  /**
   * Perform device discovery by checking for active sessions
   */
  private async performDiscovery(): Promise<void> {
    try {
      const devices = await this.getDiscoveredDevices();
      
      // Notify listeners of updated device list
      if (this.onDevicesUpdated) {
        this.onDevicesUpdated(devices);
      }

      // Clean up expired sessions
      await this.cleanupExpiredSessions();
    } catch (error) {
      console.error('Failed to perform discovery:', error);
    }
  }

  /**
   * Send heartbeat to keep device alive in discovery
   */
  private async sendHeartbeat(): Promise<void> {
    try {
      const identity = identityManager.getCurrentIdentity();
      if (!identity) return;

      await supabase.rpc('update_device_last_seen', {
        device_id_param: identity.id
      });
    } catch (error) {
      console.error('Failed to send heartbeat:', error);
    }
  }

  /**
   * Clean up expired discovery sessions
   */
  private async cleanupExpiredSessions(): Promise<void> {
    try {
      await supabase.rpc('cleanup_expired_discovery_sessions');
    } catch (error) {
      console.error('Failed to cleanup expired sessions:', error);
    }
  }

  /**
   * Get device name for this device
   */
  private getDeviceName(): string {
    // In a real implementation, this would get the actual device name
    const identity = identityManager.getCurrentIdentity();
    const deviceId = identity?.id?.slice(-8) || 'unknown';
    return `SecureChat-${deviceId}`;
  }

  /**
   * Get local IP address (simplified implementation)
   */
  private async getLocalIpAddress(): Promise<string | null> {
    try {
      // This is a simplified implementation
      // In a real app, you'd use WebRTC ICE candidates or other methods
      return '192.168.1.100'; // Placeholder
    } catch (error) {
      console.error('Failed to get local IP:', error);
      return null;
    }
  }
}

export const deviceDiscoveryManager = new DeviceDiscoveryManager();
