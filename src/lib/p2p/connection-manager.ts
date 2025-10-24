import { supabase } from "@/integrations/supabase/client";
import { identityManager } from "@/lib/identity/identity-manager";
import type { DiscoveredDevice } from "./device-discovery";

export type ConnectionState = 'pending' | 'connecting' | 'connected' | 'disconnected' | 'failed';
export type ConnectionType = 'direct' | 'relay';

export interface P2PConnection {
  id: string;
  initiatorDeviceId: string;
  responderDeviceId: string;
  connectionState: ConnectionState;
  connectionType: ConnectionType;
  signalingData?: any;
  establishedAt?: Date;
  lastActivity: Date;
  dataChannel?: RTCDataChannel;
  peerConnection?: RTCPeerConnection;
}

export interface ConnectionOffer {
  type: 'offer';
  sdp: string;
  deviceId: string;
  deviceName: string;
}

export interface ConnectionAnswer {
  type: 'answer';
  sdp: string;
  deviceId: string;
}

export interface IceCandidate {
  type: 'ice-candidate';
  candidate: RTCIceCandidate;
  deviceId: string;
}

class ConnectionManager {
  private connections: Map<string, P2PConnection> = new Map();
  private onConnectionStateChanged: ((connection: P2PConnection) => void) | null = null;
  private onMessageReceived: ((deviceId: string, message: any) => void) | null = null;

  /**
   * Initialize connection manager with event handlers
   */
  initialize(handlers: {
    onConnectionStateChanged?: (connection: P2PConnection) => void;
    onMessageReceived?: (deviceId: string, message: any) => void;
  }) {
    this.onConnectionStateChanged = handlers.onConnectionStateChanged || null;
    this.onMessageReceived = handlers.onMessageReceived || null;

    // Set up realtime listeners for connection updates
    this.setupRealtimeListeners();
  }

  /**
   * Initiate connection to a discovered device
   */
  async connectToDevice(device: DiscoveredDevice): Promise<void> {
    try {
      const identity = identityManager.getCurrentIdentity();
      if (!identity) {
        throw new Error('No identity available for connection');
      }

      console.log(`Initiating connection to device: ${device.deviceName}`);

      // Create WebRTC peer connection
      const peerConnection = this.createPeerConnection(device.deviceId);
      
      // Create data channel for messaging
      const dataChannel = peerConnection.createDataChannel('messages', {
        ordered: true
      });

      this.setupDataChannelHandlers(dataChannel, device.deviceId);

      // Create connection record in database
      const connectionData = {
        initiator_device_id: identity.id,
        responder_device_id: device.deviceId,
        connection_state: 'connecting' as ConnectionState,
        connection_type: 'direct' as ConnectionType,
        signaling_data: {},
        last_activity: new Date().toISOString()
      };

      const { data: connectionRecord, error } = await supabase
        .from('p2p_connections')
        .insert(connectionData)
        .select()
        .single();

      if (error) throw error;

      // Create local connection object
      const connection: P2PConnection = {
        id: connectionRecord.id,
        initiatorDeviceId: identity.id,
        responderDeviceId: device.deviceId,
        connectionState: 'connecting',
        connectionType: 'direct',
        lastActivity: new Date(),
        dataChannel,
        peerConnection
      };

      this.connections.set(device.deviceId, connection);

      // Create offer
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);

      // Send offer through signaling
      await this.sendSignalingMessage(device.deviceId, {
        type: 'offer',
        sdp: offer.sdp!,
        deviceId: identity.id,
        deviceName: this.getDeviceName()
      });

      this.notifyConnectionStateChanged(connection);
    } catch (error) {
      console.error('Failed to connect to device:', error);
      throw error;
    }
  }

  /**
   * Accept an incoming connection offer
   */
  async acceptConnection(offer: ConnectionOffer): Promise<void> {
    try {
      const identity = identityManager.getCurrentIdentity();
      if (!identity) {
        throw new Error('No identity available for connection');
      }

      console.log(`Accepting connection from device: ${offer.deviceName}`);

      // Create WebRTC peer connection
      const peerConnection = this.createPeerConnection(offer.deviceId);

      // Set remote description from offer
      await peerConnection.setRemoteDescription({
        type: 'offer',
        sdp: offer.sdp
      });

      // Create answer
      const answer = await peerConnection.createAnswer();
      await peerConnection.setLocalDescription(answer);

      // Find or create connection record
      let { data: connectionRecord, error } = await supabase
        .from('p2p_connections')
        .select()
        .or(`initiator_device_id.eq.${offer.deviceId},responder_device_id.eq.${identity.id}`)
        .or(`initiator_device_id.eq.${identity.id},responder_device_id.eq.${offer.deviceId}`)
        .single();

      if (error && error.code !== 'PGRST116') throw error;

      if (!connectionRecord) {
        // Create new connection record
        const { data, error: insertError } = await supabase
          .from('p2p_connections')
          .insert({
            initiator_device_id: offer.deviceId,
            responder_device_id: identity.id,
            connection_state: 'connecting',
            connection_type: 'direct',
            signaling_data: {},
            last_activity: new Date().toISOString()
          })
          .select()
          .single();

        if (insertError) throw insertError;
        connectionRecord = data;
      }

      // Create local connection object
      const connection: P2PConnection = {
        id: connectionRecord.id,
        initiatorDeviceId: offer.deviceId,
        responderDeviceId: identity.id,
        connectionState: 'connecting',
        connectionType: 'direct',
        lastActivity: new Date(),
        peerConnection
      };

      this.connections.set(offer.deviceId, connection);

      // Send answer
      await this.sendSignalingMessage(offer.deviceId, {
        type: 'answer',
        sdp: answer.sdp!,
        deviceId: identity.id
      });

      // Setup data channel handler for incoming channel
      peerConnection.ondatachannel = (event) => {
        const dataChannel = event.channel;
        connection.dataChannel = dataChannel;
        this.setupDataChannelHandlers(dataChannel, offer.deviceId);
      };

      this.notifyConnectionStateChanged(connection);
    } catch (error) {
      console.error('Failed to accept connection:', error);
      throw error;
    }
  }

  /**
   * Send message through P2P connection
   */
  async sendMessage(deviceId: string, message: any): Promise<void> {
    try {
      const connection = this.connections.get(deviceId);
      if (!connection || connection.connectionState !== 'connected') {
        throw new Error(`No active connection to device: ${deviceId}`);
      }

      if (!connection.dataChannel || connection.dataChannel.readyState !== 'open') {
        throw new Error(`Data channel not ready for device: ${deviceId}`);
      }

      const messageData = JSON.stringify(message);
      connection.dataChannel.send(messageData);

      // Update last activity
      connection.lastActivity = new Date();
      await this.updateConnectionActivity(connection.id);
    } catch (error) {
      console.error('Failed to send message:', error);
      throw error;
    }
  }

  /**
   * Get all active connections
   */
  getConnections(): P2PConnection[] {
    return Array.from(this.connections.values());
  }

  /**
   * Get connection by device ID
   */
  getConnection(deviceId: string): P2PConnection | null {
    return this.connections.get(deviceId) || null;
  }

  /**
   * Disconnect from a device
   */
  async disconnect(deviceId: string): Promise<void> {
    try {
      const connection = this.connections.get(deviceId);
      if (!connection) return;

      // Close WebRTC connection
      if (connection.peerConnection) {
        connection.peerConnection.close();
      }

      // Update database
      await supabase
        .from('p2p_connections')
        .update({
          connection_state: 'disconnected',
          last_activity: new Date().toISOString()
        })
        .eq('id', connection.id);

      // Remove from local connections
      this.connections.delete(deviceId);

      console.log(`Disconnected from device: ${deviceId}`);
    } catch (error) {
      console.error('Failed to disconnect from device:', error);
    }
  }

  /**
   * Create WebRTC peer connection with proper configuration
   */
  private createPeerConnection(deviceId: string): RTCPeerConnection {
    const configuration: RTCConfiguration = {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ],
      iceCandidatePoolSize: 10,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
      iceTransportPolicy: 'all',
      sdpSemantics: 'unified-plan'
    };

    const peerConnection = new RTCPeerConnection(configuration);

    // Handle ICE candidates
    peerConnection.onicecandidate = async (event) => {
      if (event.candidate) {
        // Validate candidate before sending
        if (this.isValidCandidate(event.candidate)) {
          await this.sendSignalingMessage(deviceId, {
            type: 'ice-candidate',
            candidate: event.candidate,
            deviceId: identityManager.getCurrentIdentity()?.id || ''
          });
        } else {
          console.warn(`Filtered out local/invalid ICE candidate for ${deviceId}:`, event.candidate.candidate);
        }
      }
    };

    // Handle ICE candidate errors
    peerConnection.onicecandidateerror = (event) => {
      console.error(`ICE candidate error for device ${deviceId}:`, (event as any).errorText || event);
    };

    // Handle connection state changes
    peerConnection.onconnectionstatechange = () => {
      const connection = this.connections.get(deviceId);
      if (!connection) return;

      const state = peerConnection.connectionState;
      let newState: ConnectionState;

      switch (state) {
        case 'connected':
          newState = 'connected';
          connection.establishedAt = new Date();
          break;
        case 'disconnected':
        case 'closed':
          newState = 'disconnected';
          break;
        case 'failed':
          newState = 'failed';
          break;
        default:
          newState = 'connecting';
      }

      connection.connectionState = newState;
      this.updateConnectionState(connection.id, newState);
      this.notifyConnectionStateChanged(connection);
    };

    // Ensure DTLS-SRTP is negotiated (implicitly enforced by rtcpMuxPolicy)
    // Additional error handling can be hooked via peerConnection.onsignalingstatechange
    peerConnection.onsignalingstatechange = () => {
      const state = peerConnection.signalingState;
      if (state === 'closed') {
        console.warn(`Signaling state closed for device ${deviceId}`);
      }
    };

    return peerConnection;
  }

  /**
   * Validate an ICE candidate similar to the WebRTC helper. This prevents
   * leaking local/private IP addresses and filters unsupported transports.
   */
  private isValidCandidate(candidate: RTCIceCandidate | RTCIceCandidateInit): boolean {
    try {
      const cand = typeof (candidate as any).candidate === 'string' ? (candidate as any).candidate : (candidate as any);
      if (!cand) return false;
      // Basic syntax check
      const candidateStr = typeof cand === 'string' ? cand : (cand as any).toString();
      if (!candidateStr.startsWith('candidate:')) return false;
      const parts = candidateStr.split(' ');
      const address = parts[4];
      const typeIndex = parts.indexOf('typ');
      const type = typeIndex !== -1 ? parts[typeIndex + 1] : null;
      const protocol = parts[2]?.toLowerCase();
      if (protocol === 'tcp') return false;
      if (type === 'relay' || type === 'srflx') return true;
      if (type === 'host') {
        if (!address) return false;
        if (address.includes(':')) {
          return !address.toLowerCase().startsWith('fe80');
        }
        if (address.startsWith('10.') || address.startsWith('192.168.') || address.match(/^172\.(1[6-9]|2[0-9]|3[0-1])\./)) {
          return false;
        }
        if (address.startsWith('169.254.')) {
          return false;
        }
        return true;
      }
      return false;
    } catch (e) {
      console.error('Error validating ICE candidate:', e);
      return false;
    }
  }

  /**
   * Setup data channel event handlers
   */
  private setupDataChannelHandlers(dataChannel: RTCDataChannel, deviceId: string): void {
    dataChannel.onopen = () => {
      console.log(`Data channel opened for device: ${deviceId}`);
      const connection = this.connections.get(deviceId);
      if (connection) {
        connection.connectionState = 'connected';
        this.updateConnectionState(connection.id, 'connected');
        this.notifyConnectionStateChanged(connection);
      }
    };

    dataChannel.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        if (this.onMessageReceived) {
          this.onMessageReceived(deviceId, message);
        }
      } catch (error) {
        console.error('Failed to parse received message:', error);
      }
    };

    dataChannel.onerror = (error) => {
      console.error(`Data channel error for device ${deviceId}:`, error);
    };

    dataChannel.onclose = () => {
      console.log(`Data channel closed for device: ${deviceId}`);
    };
  }

  /**
   * Send signaling message through database
   */
  private async sendSignalingMessage(deviceId: string, message: any): Promise<void> {
    try {
      // In a real implementation, this would use a more efficient signaling mechanism
      // For now, we'll use the database as a simple signaling channel
      console.log(`Sending signaling message to ${deviceId}:`, message.type);
      
      // Update connection with signaling data
      const identity = identityManager.getCurrentIdentity();
      if (!identity) return;

      await supabase
        .from('p2p_connections')
        .update({
          signaling_data: message,
          last_activity: new Date().toISOString()
        })
        .or(`initiator_device_id.eq.${identity.id},responder_device_id.eq.${identity.id}`)
        .or(`initiator_device_id.eq.${deviceId},responder_device_id.eq.${deviceId}`);
    } catch (error) {
      console.error('Failed to send signaling message:', error);
    }
  }

  /**
   * Setup realtime listeners for connection updates
   */
  private setupRealtimeListeners(): void {
    const identity = identityManager.getCurrentIdentity();
    if (!identity) return;

    // Listen for connection updates
    supabase
      .channel('p2p_connections')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'p2p_connections',
          filter: `or(initiator_device_id.eq.${identity.id},responder_device_id.eq.${identity.id})`
        },
        (payload) => {
          console.log('Connection update received:', payload);
          // Handle signaling messages and connection state changes
          this.handleConnectionUpdate(payload);
        }
      )
      .subscribe();
  }

  /**
   * Handle connection updates from realtime
   */
  private async handleConnectionUpdate(payload: any): Promise<void> {
    try {
      if (payload.eventType === 'UPDATE' && payload.new.signaling_data) {
        const signalingData = payload.new.signaling_data;
        const connection = this.connections.get(signalingData.deviceId);

        if (connection && connection.peerConnection) {
          if (signalingData.type === 'answer') {
            await connection.peerConnection.setRemoteDescription({
              type: 'answer',
              sdp: signalingData.sdp
            });
          } else if (signalingData.type === 'ice-candidate') {
            // Validate candidate before adding
            if (this.isValidCandidate(signalingData.candidate)) {
              try {
                await connection.peerConnection.addIceCandidate(signalingData.candidate);
              } catch (err) {
                console.error('Failed to add remote ICE candidate:', err);
              }
            } else {
              console.warn('Discarded invalid remote ICE candidate:', signalingData.candidate);
            }
          }
        }
      }
    } catch (error) {
      console.error('Failed to handle connection update:', error);
    }
  }

  /**
   * Update connection state in database
   */
  private async updateConnectionState(connectionId: string, state: ConnectionState): Promise<void> {
    try {
      await supabase
        .from('p2p_connections')
        .update({
          connection_state: state,
          last_activity: new Date().toISOString(),
          ...(state === 'connected' ? { established_at: new Date().toISOString() } : {})
        })
        .eq('id', connectionId);
    } catch (error) {
      console.error('Failed to update connection state:', error);
    }
  }

  /**
   * Update connection activity timestamp
   */
  private async updateConnectionActivity(connectionId: string): Promise<void> {
    try {
      await supabase
        .from('p2p_connections')
        .update({
          last_activity: new Date().toISOString()
        })
        .eq('id', connectionId);
    } catch (error) {
      console.error('Failed to update connection activity:', error);
    }
  }

  /**
   * Notify listeners of connection state changes
   */
  private notifyConnectionStateChanged(connection: P2PConnection): void {
    if (this.onConnectionStateChanged) {
      this.onConnectionStateChanged(connection);
    }
  }

  /**
   * Get device name for this device
   */
  private getDeviceName(): string {
    const identity = identityManager.getCurrentIdentity();
    const deviceId = identity?.id?.slice(-8) || 'unknown';
    return `SecureChat-${deviceId}`;
  }
}

export const connectionManager = new ConnectionManager();