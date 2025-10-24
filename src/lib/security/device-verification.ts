interface DeviceInfo {
  id: string;
  name: string;
  publicKey: string;
  fingerprint: string;
  isVerified: boolean;
  isTrusted: boolean;
  lastSeen: Date;
  addedAt: Date;
  verifiedAt?: Date;
  verifiedBy?: string;
  deviceType: 'mobile' | 'desktop' | 'tablet' | 'unknown';
  os?: string;
  browser?: string;
  location?: {
    country: string;
    city: string;
    ip: string;
  };
  capabilities: {
    supportsWebAuthn: boolean;
    supportsNotifications: boolean;
    supportsFileSharing: boolean;
  };
}

interface VerificationChallenge {
  id: string;
  deviceId: string;
  challenge: string;
  expiresAt: Date;
  attempts: number;
  maxAttempts: number;
  status: 'pending' | 'completed' | 'failed' | 'expired';
}

interface VerificationMethod {
  type: 'qr_code' | 'numeric_code' | 'biometric' | 'backup_key';
  name: string;
  description: string;
  available: boolean;
  recommended: boolean;
}

export class DeviceVerificationManager {
  private devices: Map<string, DeviceInfo> = new Map();
  private challenges: Map<string, VerificationChallenge> = new Map();
  private verificationMethods: VerificationMethod[] = [
    {
      type: 'qr_code',
      name: 'QR Code Verification',
      description: 'Scan QR code with existing trusted device',
      available: true,
      recommended: true
    },
    {
      type: 'numeric_code',
      name: 'Numeric Code',
      description: 'Enter 6-digit verification code',
      available: true,
      recommended: false
    },
    {
      type: 'biometric',
      name: 'Biometric Verification',
      description: 'Use fingerprint or face recognition',
      available: false,
      recommended: true
    },
    {
      type: 'backup_key',
      name: 'Backup Key Recovery',
      description: 'Use backup recovery key',
      available: true,
      recommended: false
    }
  ];

  constructor() {
    this.loadDevices();
    this.loadChallenges();
    this.checkBiometricAvailability();
  }

  /**
   * Register a new device
   */
  async registerDevice(deviceInfo: Omit<DeviceInfo, 'id' | 'addedAt' | 'lastSeen' | 'isVerified' | 'isTrusted'>): Promise<DeviceInfo> {
    const device: DeviceInfo = {
      ...deviceInfo,
      id: crypto.randomUUID(),
      addedAt: new Date(),
      lastSeen: new Date(),
      isVerified: false,
      isTrusted: false
    };

    this.devices.set(device.id, device);
    this.saveDevices();

    // Create verification challenge
    await this.createVerificationChallenge(device.id);

    return device;
  }

  /**
   * Get all registered devices
   */
  getDevices(): DeviceInfo[] {
    return Array.from(this.devices.values()).sort((a, b) => 
      b.lastSeen.getTime() - a.lastSeen.getTime()
    );
  }

  /**
   * Get a specific device
   */
  getDevice(deviceId: string): DeviceInfo | undefined {
    return this.devices.get(deviceId);
  }

  /**
   * Get trusted devices only
   */
  getTrustedDevices(): DeviceInfo[] {
    return this.getDevices().filter(device => device.isTrusted);
  }

  /**
   * Get unverified devices
   */
  getUnverifiedDevices(): DeviceInfo[] {
    return this.getDevices().filter(device => !device.isVerified);
  }

  /**
   * Create verification challenge for a device
   */
  async createVerificationChallenge(deviceId: string): Promise<VerificationChallenge> {
    const challenge: VerificationChallenge = {
      id: crypto.randomUUID(),
      deviceId,
      challenge: this.generateVerificationCode(),
      expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 minutes
      attempts: 0,
      maxAttempts: 3,
      status: 'pending'
    };

    this.challenges.set(challenge.id, challenge);
    this.saveChallenges();

    return challenge;
  }

  /**
   * Verify a device with code
   */
  async verifyDeviceWithCode(
    challengeId: string, 
    code: string,
    verifiedBy: string
  ): Promise<{ success: boolean; error?: string; device?: DeviceInfo }> {
    const challenge = this.challenges.get(challengeId);
    
    if (!challenge) {
      return { success: false, error: 'Invalid challenge' };
    }

    if (challenge.status !== 'pending') {
      return { success: false, error: 'Challenge already completed or expired' };
    }

    if (new Date() > challenge.expiresAt) {
      challenge.status = 'expired';
      this.saveChallenges();
      return { success: false, error: 'Challenge has expired' };
    }

    challenge.attempts++;

    if (challenge.attempts >= challenge.maxAttempts) {
      challenge.status = 'failed';
      this.saveChallenges();
      return { success: false, error: 'Maximum attempts exceeded' };
    }

    if (challenge.challenge !== code) {
      this.saveChallenges();
      return { 
        success: false, 
        error: `Invalid code. ${challenge.maxAttempts - challenge.attempts} attempts remaining.` 
      };
    }

    // Code is correct
    challenge.status = 'completed';
    this.saveChallenges();

    // Mark device as verified
    const device = this.devices.get(challenge.deviceId);
    if (device) {
      device.isVerified = true;
      device.isTrusted = true;
      device.verifiedAt = new Date();
      device.verifiedBy = verifiedBy;
      this.saveDevices();

      return { success: true, device };
    }

    return { success: false, error: 'Device not found' };
  }

  /**
   * Verify device with QR code
   */
  async verifyDeviceWithQR(
    deviceId: string,
    qrData: string,
    verifiedBy: string
  ): Promise<{ success: boolean; error?: string; device?: DeviceInfo }> {
    try {
      const parsedData = JSON.parse(qrData);
      
      if (parsedData.deviceId !== deviceId) {
        return { success: false, error: 'QR code does not match device' };
      }

      if (parsedData.timestamp && Date.now() - parsedData.timestamp > 5 * 60 * 1000) {
        return { success: false, error: 'QR code has expired' };
      }

      const device = this.devices.get(deviceId);
      if (!device) {
        return { success: false, error: 'Device not found' };
      }

      // Verify signature if present
      if (parsedData.signature && device.publicKey) {
        const isValid = await this.verifyQRSignature(parsedData, device.publicKey);
        if (!isValid) {
          return { success: false, error: 'Invalid QR code signature' };
        }
      }

      device.isVerified = true;
      device.isTrusted = true;
      device.verifiedAt = new Date();
      device.verifiedBy = verifiedBy;
      this.saveDevices();

      return { success: true, device };
    } catch (error) {
      return { success: false, error: 'Invalid QR code format' };
    }
  }

  /**
   * Generate QR code data for device verification
   */
  generateVerificationQR(deviceId: string): string {
    const device = this.devices.get(deviceId);
    if (!device) {
      throw new Error('Device not found');
    }

    const qrData = {
      deviceId,
      fingerprint: device.fingerprint,
      timestamp: Date.now(),
      type: 'device_verification'
    };

    return JSON.stringify(qrData);
  }

  /**
   * Revoke device trust
   */
  revokeDeviceTrust(deviceId: string, revokedBy: string): boolean {
    const device = this.devices.get(deviceId);
    if (!device) return false;

    device.isTrusted = false;
    device.isVerified = false;
    device.verifiedAt = undefined;
    device.verifiedBy = undefined;

    this.saveDevices();
    return true;
  }

  /**
   * Remove device completely
   */
  removeDevice(deviceId: string): boolean {
    const removed = this.devices.delete(deviceId);
    if (removed) {
      this.saveDevices();
      
      // Remove associated challenges
      for (const [challengeId, challenge] of this.challenges) {
        if (challenge.deviceId === deviceId) {
          this.challenges.delete(challengeId);
        }
      }
      this.saveChallenges();
    }
    return removed;
  }

  /**
   * Update device last seen
   */
  updateDeviceLastSeen(deviceId: string): void {
    const device = this.devices.get(deviceId);
    if (device) {
      device.lastSeen = new Date();
      this.saveDevices();
    }
  }

  /**
   * Get available verification methods
   */
  getVerificationMethods(): VerificationMethod[] {
    return [...this.verificationMethods];
  }

  /**
   * Get device statistics
   */
  getDeviceStatistics(): {
    total: number;
    verified: number;
    trusted: number;
    online: number;
    byType: Record<string, number>;
  } {
    const devices = this.getDevices();
    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);

    const byType: Record<string, number> = {};
    for (const device of devices) {
      byType[device.deviceType] = (byType[device.deviceType] || 0) + 1;
    }

    return {
      total: devices.length,
      verified: devices.filter(d => d.isVerified).length,
      trusted: devices.filter(d => d.isTrusted).length,
      online: devices.filter(d => d.lastSeen >= fiveMinutesAgo).length,
      byType
    };
  }

  /**
   * Get pending challenges
   */
  getPendingChallenges(): VerificationChallenge[] {
    return Array.from(this.challenges.values())
      .filter(challenge => challenge.status === 'pending')
      .sort((a, b) => b.expiresAt.getTime() - a.expiresAt.getTime());
  }

  /**
   * Clean up expired challenges
   */
  cleanupExpiredChallenges(): number {
    const now = new Date();
    let removed = 0;

    for (const [challengeId, challenge] of this.challenges) {
      if (challenge.expiresAt < now && challenge.status === 'pending') {
        challenge.status = 'expired';
        removed++;
      }
    }

    if (removed > 0) {
      this.saveChallenges();
    }

    return removed;
  }

  /**
   * Generate verification code
   */
  private generateVerificationCode(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  /**
   * Verify QR signature
   */
  private async verifyQRSignature(qrData: any, publicKey: string): Promise<boolean> {
    // Simplified signature verification
    // In a real implementation, you'd use proper cryptographic verification
    return true;
  }

  /**
   * Check biometric availability
   */
  private async checkBiometricAvailability(): Promise<void> {
    try {
      const biometricMethod = this.verificationMethods.find(m => m.type === 'biometric');
      if (biometricMethod) {
        biometricMethod.available = 'credentials' in navigator && 'create' in navigator.credentials;
      }
    } catch {
      const biometricMethod = this.verificationMethods.find(m => m.type === 'biometric');
      if (biometricMethod) {
        biometricMethod.available = false;
      }
    }
  }

  /**
   * Save devices to storage
   */
  private saveDevices(): void {
    const devicesArray = Array.from(this.devices.entries());
    localStorage.setItem('verified_devices', JSON.stringify(devicesArray));
  }

  /**
   * Load devices from storage
   */
  private loadDevices(): void {
    try {
      const saved = localStorage.getItem('verified_devices');
      if (saved) {
        const devicesArray: [string, DeviceInfo][] = JSON.parse(saved, (key, value) => {
          if (key === 'addedAt' || key === 'lastSeen' || key === 'verifiedAt') {
            return new Date(value);
          }
          return value;
        });
        this.devices = new Map(devicesArray);
      }
    } catch (error) {
      console.error('Failed to load devices:', error);
      this.devices = new Map();
    }
  }

  /**
   * Save challenges to storage
   */
  private saveChallenges(): void {
    const challengesArray = Array.from(this.challenges.entries());
    localStorage.setItem('verification_challenges', JSON.stringify(challengesArray));
  }

  /**
   * Load challenges from storage
   */
  private loadChallenges(): void {
    try {
      const saved = localStorage.getItem('verification_challenges');
      if (saved) {
        const challengesArray: [string, VerificationChallenge][] = JSON.parse(saved, (key, value) => {
          if (key === 'expiresAt') {
            return new Date(value);
          }
          return value;
        });
        this.challenges = new Map(challengesArray);
      }
    } catch (error) {
      console.error('Failed to load challenges:', error);
      this.challenges = new Map();
    }
  }
}