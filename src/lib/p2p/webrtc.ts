import { EventEmitter } from 'events';

export interface PeerConnection {
  id: string;
  connection: RTCPeerConnection;
  dataChannel?: RTCDataChannel;
  state: 'connecting' | 'connected' | 'disconnected' | 'failed';
}

export interface P2PMessage {
  type: 'message' | 'file' | 'presence' | 'ack';
  id: string;
  data: any;
  timestamp: number;
}

class P2PNetwork extends EventEmitter {
  private peers: Map<string, PeerConnection> = new Map();
  private localId: string;
  /**
   * WebRTC configuration
   *
   * We provide a default set of public STUN servers and enforce
   * policies that maximise security. `bundlePolicy: "max-bundle"`
   * and `rtcpMuxPolicy: "require"` ensure that all media and data
   * flows are multiplexed over a single transport and that RTP/RTCP
   * must be multiplexed, which implicitly enables DTLS-SRTP. The
   * `iceTransportPolicy` remains `'all'` to allow both relayed and
   * reflexive candidates, but only validated candidates will be
   * emitted/accepted (see `isValidCandidate`).
   */
  private rtcConfig: RTCConfiguration = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ],
    iceCandidatePoolSize: 10,
    bundlePolicy: 'max-bundle',
    rtcpMuxPolicy: 'require',
    iceTransportPolicy: 'all',
    // Use unified-plan semantics for modern browsers
    sdpSemantics: 'unified-plan'
  };

  constructor(localId: string) {
    super();
    this.localId = localId;
  }

  /**
   * Create a new peer connection for outgoing connection
   */
  async createPeerConnection(peerId: string): Promise<RTCSessionDescription> {
    const connection = new RTCPeerConnection(this.rtcConfig);
    
    // Create data channel for messaging
    const dataChannel = connection.createDataChannel('messages', {
      ordered: true
    });
    
    this.setupDataChannel(dataChannel, peerId);
    this.setupPeerConnection(connection, peerId, dataChannel);
    
    const offer = await connection.createOffer();
    await connection.setLocalDescription(offer);
    
    return new RTCSessionDescription(offer);
  }

  /**
   * Handle incoming connection offer
   */
  async handleOffer(peerId: string, offer: RTCSessionDescription): Promise<RTCSessionDescription> {
    const connection = new RTCPeerConnection(this.rtcConfig);
    
    this.setupPeerConnection(connection, peerId);
    
    // Handle incoming data channel
    connection.ondatachannel = (event) => {
      const dataChannel = event.channel;
      this.setupDataChannel(dataChannel, peerId);
      
      const peer = this.peers.get(peerId);
      if (peer) {
        peer.dataChannel = dataChannel;
      }
    };
    
    await connection.setRemoteDescription(offer);
    const answer = await connection.createAnswer();
    await connection.setLocalDescription(answer);
    
    return new RTCSessionDescription(answer);
  }

  /**
   * Handle incoming connection answer
   */
  async handleAnswer(peerId: string, answer: RTCSessionDescription): Promise<void> {
    const peer = this.peers.get(peerId);
    if (!peer) throw new Error(`Peer ${peerId} not found`);
    
    await peer.connection.setRemoteDescription(answer);
  }

  /**
   * Handle incoming ICE candidate
   */
  async handleIceCandidate(peerId: string, candidate: RTCIceCandidate): Promise<void> {
    const peer = this.peers.get(peerId);
    if (!peer) throw new Error(`Peer ${peerId} not found`);
    try {
      if (this.isValidCandidate(candidate)) {
        await peer.connection.addIceCandidate(candidate);
      } else {
        console.warn(`Discarding invalid ICE candidate from ${peerId}:`, candidate.candidate);
      }
    } catch (error) {
      console.error('Failed to add ICE candidate:', error);
    }
  }

  /**
   * Setup peer connection event handlers
   */
  private setupPeerConnection(connection: RTCPeerConnection, peerId: string, dataChannel?: RTCDataChannel): void {
    const peer: PeerConnection = {
      id: peerId,
      connection,
      dataChannel,
      state: 'connecting'
    };
    
    this.peers.set(peerId, peer);
    
    connection.onicecandidate = (event) => {
      if (event.candidate) {
        // Validate candidate before emitting to avoid leaking local addresses or unsupported transports
        if (this.isValidCandidate(event.candidate)) {
          this.emit('iceCandidate', peerId, event.candidate);
        } else {
          console.warn(`Filtered local/invalid ICE candidate for ${peerId}:`, event.candidate.candidate);
        }
      }
    };

    // Listen for ICE candidate errors
    connection.onicecandidateerror = (event) => {
      console.error(`ICE candidate error for peer ${peerId}:`, (event as any).errorText || event);
    };
    
    connection.onconnectionstatechange = () => {
      const state = connection.connectionState;
      peer.state = state as any;
      
      console.log(`Peer ${peerId} connection state: ${state}`);
      
      if (state === 'connected') {
        this.emit('peerConnected', peerId);
      } else if (state === 'disconnected' || state === 'failed') {
        this.emit('peerDisconnected', peerId);
        this.peers.delete(peerId);
      }
    };
    
    connection.onicegatheringstatechange = () => {
      console.log(`ICE gathering state for ${peerId}: ${connection.iceGatheringState}`);
    };
  }

  /**
   * Setup data channel event handlers
   */
  private setupDataChannel(dataChannel: RTCDataChannel, peerId: string): void {
    dataChannel.onopen = () => {
      console.log(`Data channel opened with ${peerId}`);
      this.emit('channelOpen', peerId);
    };
    
    dataChannel.onclose = () => {
      console.log(`Data channel closed with ${peerId}`);
      this.emit('channelClose', peerId);
    };
    
    dataChannel.onmessage = (event) => {
      try {
        const message: P2PMessage = JSON.parse(event.data);
        console.log(`Received message from ${peerId}:`, message);
        this.emit('message', peerId, message);
      } catch (error) {
        console.error('Failed to parse message:', error);
      }
    };
    
    dataChannel.onerror = (error) => {
      console.error(`Data channel error with ${peerId}:`, error);
      this.emit('channelError', peerId, error);
    };
  }

  /**
   * Validate an ICE candidate before sending/accepting it.
   *
   * This function performs basic checks on the candidate string to
   * filter out candidates that could leak local IP addresses or
   * utilise unsupported protocols. It allows relay and server
   * reflexive candidates and host candidates that are not
   * private/reserved addresses. The candidate parameter can be
   * either an RTCIceCandidate instance or a plain object.
   */
  private isValidCandidate(candidate: RTCIceCandidate | RTCIceCandidateInit): boolean {
    try {
      const cand = typeof (candidate as any).candidate === 'string' ? (candidate as any).candidate : (candidate as any);
      if (!cand) return false;
      // Basic syntax check
      if (typeof cand === 'string' && !cand.startsWith('candidate:')) return false;
      const candidateStr = typeof cand === 'string' ? cand : (cand as any).toString();
      // Split candidate string into parts
      const parts = candidateStr.split(' ');
      // Candidate structure: candidate:<foundation> <component> <protocol> <priority> <address> <port> typ <type> ...
      // We care about address and type
      const address = parts[4];
      const typeIndex = parts.indexOf('typ');
      const type = typeIndex !== -1 ? parts[typeIndex + 1] : null;
      const protocol = parts[2]?.toLowerCase();
      // Disallow tcp transport
      if (protocol === 'tcp') return false;
      // Allow relay candidates always
      if (type === 'relay') return true;
      // Allow server reflexive candidates
      if (type === 'srflx') return true;
      // For host candidates, ensure address is not private/reserved
      if (type === 'host') {
        if (!address) return false;
        // Check for IPv6 link-local starting with fe80
        if (address.includes(':')) {
          return !address.toLowerCase().startsWith('fe80');
        }
        // IPv4 private ranges: 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16
        if (address.startsWith('10.') || address.startsWith('192.168.') || address.match(/^172\.(1[6-9]|2[0-9]|3[0-1])\./)) {
          return false;
        }
        // 169.254/16 (link-local)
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
   * Send message to a specific peer
   */
  sendMessage(peerId: string, message: Omit<P2PMessage, 'timestamp'>): void {
    const peer = this.peers.get(peerId);
    if (!peer || !peer.dataChannel || peer.dataChannel.readyState !== 'open') {
      console.warn(`Cannot send message to ${peerId}: channel not ready`);
      return;
    }
    
    const fullMessage: P2PMessage = {
      ...message,
      timestamp: Date.now()
    };
    
    try {
      peer.dataChannel.send(JSON.stringify(fullMessage));
    } catch (error) {
      console.error(`Failed to send message to ${peerId}:`, error);
    }
  }

  /**
   * Broadcast message to all connected peers
   */
  broadcast(message: Omit<P2PMessage, 'timestamp'>): void {
    for (const [peerId] of this.peers) {
      this.sendMessage(peerId, message);
    }
  }

  /**
   * Get list of connected peers
   */
  getConnectedPeers(): string[] {
    return Array.from(this.peers.keys()).filter(peerId => {
      const peer = this.peers.get(peerId);
      return peer?.state === 'connected' && peer.dataChannel?.readyState === 'open';
    });
  }

  /**
   * Disconnect from a specific peer
   */
  disconnectPeer(peerId: string): void {
    const peer = this.peers.get(peerId);
    if (peer) {
      peer.dataChannel?.close();
      peer.connection.close();
      this.peers.delete(peerId);
    }
  }

  /**
   * Disconnect from all peers
   */
  disconnectAll(): void {
    for (const [peerId] of this.peers) {
      this.disconnectPeer(peerId);
    }
  }

  /**
   * Get peer connection state
   */
  getPeerState(peerId: string): string | null {
    const peer = this.peers.get(peerId);
    return peer ? peer.state : null;
  }
}

export default P2PNetwork;