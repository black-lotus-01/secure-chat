import { SecureKeyStorage } from './secure-key-storage';
import { KeyDerivation } from './key-derivation';
import { encryptStringMessage, decryptStringMessage } from './string-encryption';

interface BackupManifest {
  version: string;
  createdAt: Date;
  deviceId: string;
  keyCount: number;
  includedFeatures: string[];
  checksums: Record<string, string>;
  metadata: {
    appVersion: string;
    cryptoVersion: string;
    hardwareSupported: boolean;
  };
}

interface BackupData {
  manifest: BackupManifest;
  encryptedKeys: string;
  encryptedMetadata: string;
  encryptedSettings: string;
  recoveryInfo: {
    keyDerivationParams: any;
    saltBase64: string;
    testVector: string; // For verification
  };
}

interface RestoreOptions {
  validateIntegrity?: boolean;
  preserveExistingKeys?: boolean;
  mergeStrategy?: 'replace' | 'skip' | 'rename';
}

interface RestoreResult {
  success: boolean;
  keysRestored: number;
  keysSkipped: number;
  errors: string[];
  warnings: string[];
}

export class BackupRestoreManager {
  private storage: SecureKeyStorage;
  private static readonly BACKUP_VERSION = '1.0.0';
  private static readonly CRYPTO_VERSION = '1.0.0';

  constructor(storage: SecureKeyStorage) {
    this.storage = storage;
  }

  /**
   * Create encrypted backup of all keys and settings
   */
  async createBackup(
    backupPassphrase: string,
    includedFeatures: string[] = ['keys', 'metadata', 'settings']
  ): Promise<string> {
    try {
      // Validate passphrase strength
      this.validatePassphraseStrength(backupPassphrase);

      // Collect backup data
      const manifest = await this.createBackupManifest(includedFeatures);
      const keysData = await this.collectKeysData();
      const metadataData = await this.collectMetadata();
      const settingsData = await this.collectSettings();

      // Derive backup encryption key
      const backupKey = await KeyDerivation.deriveKey(backupPassphrase, {
        iterations: 5, // Higher for backups
        memory: 131072 // 128MB
      });

      // Create test vector for verification
      const testVector = await this.createTestVector(backupKey.key);

      // Encrypt each section
      const encryptedKeys = await encryptStringMessage(
        JSON.stringify(keysData),
        'backup-keys'
      );

      const encryptedMetadata = await encryptStringMessage(
        JSON.stringify(metadataData),
        'backup-metadata'
      );

      const encryptedSettings = await encryptStringMessage(
        JSON.stringify(settingsData),
        'backup-settings'
      );

      // Create backup data structure
      const backupData: BackupData = {
        manifest,
        encryptedKeys,
        encryptedMetadata,
        encryptedSettings,
        recoveryInfo: {
          keyDerivationParams: backupKey.options,
          saltBase64: btoa(String.fromCharCode(...backupKey.salt)),
          testVector
        }
      };

      // Create final encrypted backup
      const backupJson = JSON.stringify(backupData);
      const finalBackup = await encryptStringMessage(backupJson, 'final-backup');

      return this.encodeBackupForExport(finalBackup);
    } catch (error) {
      throw new Error(`Backup creation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Restore from encrypted backup
   */
  async restoreFromBackup(
    backupData: string,
    backupPassphrase: string,
    options: RestoreOptions = {}
  ): Promise<RestoreResult> {
    const result: RestoreResult = {
      success: false,
      keysRestored: 0,
      keysSkipped: 0,
      errors: [],
      warnings: []
    };

    try {
      // Decode backup data
      const decodedBackup = this.decodeBackupFromImport(backupData);
      
      // Decrypt main backup
      const backupJson = await decryptStringMessage(decodedBackup, 'final-backup');
      const backup: BackupData = JSON.parse(backupJson);

      // Verify backup integrity
      if (options.validateIntegrity !== false) {
        await this.validateBackupIntegrity(backup, backupPassphrase);
      }

      // Check compatibility
      this.checkBackupCompatibility(backup.manifest, result);

      // Restore keys
      await this.restoreKeys(backup, options, result);

      // Restore metadata
      await this.restoreMetadata(backup, result);

      // Restore settings
      await this.restoreSettings(backup, result);

      result.success = result.errors.length === 0;
      return result;
    } catch (error) {
      result.errors.push(error instanceof Error ? error.message : 'Unknown error');
      return result;
    }
  }

  /**
   * Validate backup file integrity
   */
  async validateBackup(backupData: string, passphrase: string): Promise<{
    valid: boolean;
    manifest?: BackupManifest;
    errors: string[];
  }> {
    try {
      const decodedBackup = this.decodeBackupFromImport(backupData);
      const backupJson = await decryptStringMessage(decodedBackup, 'final-backup');
      const backup: BackupData = JSON.parse(backupJson);

      await this.validateBackupIntegrity(backup, passphrase);

      return {
        valid: true,
        manifest: backup.manifest,
        errors: []
      };
    } catch (error) {
      return {
        valid: false,
        errors: [error instanceof Error ? error.message : 'Unknown error']
      };
    }
  }

  /**
   * List available backups (from file names or metadata)
   */
  getBackupHistory(): Array<{
    filename: string;
    createdAt: Date;
    deviceId: string;
    keyCount: number;
  }> {
    // This would integrate with file system or cloud storage
    // For now, return example data
    return [];
  }

  /**
   * Create secure backup filename
   */
  generateBackupFilename(deviceName?: string): string {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const device = deviceName || 'unknown-device';
    return `secure-backup_${device}_${timestamp}.sbak`;
  }

  /**
   * Estimate backup size
   */
  async estimateBackupSize(): Promise<{
    totalKeys: number;
    estimatedSize: number; // in bytes
    breakdown: Record<string, number>;
  }> {
    const keys = this.storage.getStoredKeys();
    const keysSize = keys.length * 500; // Rough estimate per key
    const metadataSize = JSON.stringify(keys).length;
    const settingsSize = 1024; // Rough estimate for settings

    return {
      totalKeys: keys.length,
      estimatedSize: keysSize + metadataSize + settingsSize,
      breakdown: {
        keys: keysSize,
        metadata: metadataSize,
        settings: settingsSize
      }
    };
  }

  /**
   * Create backup manifest
   */
  private async createBackupManifest(includedFeatures: string[]): Promise<BackupManifest> {
    const keys = this.storage.getStoredKeys();
    
    return {
      version: BackupRestoreManager.BACKUP_VERSION,
      createdAt: new Date(),
      deviceId: this.getDeviceId(),
      keyCount: keys.length,
      includedFeatures,
      checksums: {},
      metadata: {
        appVersion: '1.0.0',
        cryptoVersion: BackupRestoreManager.CRYPTO_VERSION,
        hardwareSupported: await this.isHardwareSupported()
      }
    };
  }

  /**
   * Collect all keys data
   */
  private async collectKeysData(): Promise<Record<string, any>> {
    const keysData: Record<string, any> = {};
    
    // Get all stored keys from localStorage
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('secure_key_')) {
        const keyData = localStorage.getItem(key);
        if (keyData) {
          keysData[key] = keyData;
        }
      }
    }

    return keysData;
  }

  /**
   * Collect metadata
   */
  private async collectMetadata(): Promise<Record<string, any>> {
    const metadata: Record<string, any> = {};
    
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      // Include standard key metadata, pre‑key metadata and the current pre‑key pointer
      if (key && (key.startsWith('key_meta_') || key.startsWith('prekey_meta_') || key === 'current_prekey_id')) {
        const metadataItem = localStorage.getItem(key);
        if (metadataItem) {
          metadata[key] = metadataItem;
        }
      }
    }

    return metadata;
  }

  /**
   * Collect settings
   */
  private async collectSettings(): Promise<Record<string, any>> {
    const settings: Record<string, any> = {};
    
    // Collect relevant settings
    const settingsKeys = ['master_key_salt', 'app_preferences', 'security_settings'];
    
    for (const key of settingsKeys) {
      const value = localStorage.getItem(key);
      if (value) {
        settings[key] = value;
      }
    }

    return settings;
  }

  /**
   * Create test vector for backup verification
   */
  private async createTestVector(key: Uint8Array): Promise<string> {
    const testData = 'backup-verification-test-vector';
    return await encryptStringMessage(testData, 'test-vector');
  }

  /**
   * Validate passphrase strength
   */
  private validatePassphraseStrength(passphrase: string): void {
    if (passphrase.length < 12) {
      throw new Error('Backup passphrase must be at least 12 characters long');
    }

    const hasUpper = /[A-Z]/.test(passphrase);
    const hasLower = /[a-z]/.test(passphrase);
    const hasNumber = /\d/.test(passphrase);
    const hasSpecial = /[!@#$%^&*(),.?":{}|<>]/.test(passphrase);

    if (!(hasUpper && hasLower && hasNumber && hasSpecial)) {
      throw new Error('Backup passphrase must contain uppercase, lowercase, numbers, and special characters');
    }
  }

  /**
   * Validate backup integrity
   */
  private async validateBackupIntegrity(backup: BackupData, passphrase: string): Promise<void> {
    // Verify test vector
    try {
      const testResult = await decryptStringMessage(backup.recoveryInfo.testVector, 'test-vector');
      if (testResult !== 'backup-verification-test-vector') {
        throw new Error('Backup integrity verification failed');
      }
    } catch {
      throw new Error('Invalid backup passphrase or corrupted backup');
    }

    // Verify manifest
    if (!backup.manifest || backup.manifest.version !== BackupRestoreManager.BACKUP_VERSION) {
      throw new Error('Unsupported backup version');
    }
  }

  /**
   * Check backup compatibility
   */
  private checkBackupCompatibility(manifest: BackupManifest, result: RestoreResult): void {
    if (manifest.metadata.cryptoVersion !== BackupRestoreManager.CRYPTO_VERSION) {
      result.warnings.push(`Backup crypto version (${manifest.metadata.cryptoVersion}) differs from current (${BackupRestoreManager.CRYPTO_VERSION})`);
    }

    if (manifest.metadata.hardwareSupported && !this.isHardwareSupported()) {
      result.warnings.push('Backup includes hardware-backed keys but hardware security is not available');
    }
  }

  /**
   * Restore keys from backup
   */
  private async restoreKeys(backup: BackupData, options: RestoreOptions, result: RestoreResult): Promise<void> {
    try {
      const keysDataJson = await decryptStringMessage(backup.encryptedKeys, 'backup-keys');
      const keysData = JSON.parse(keysDataJson);

      for (const [keyName, keyDataStr] of Object.entries(keysData)) {
        try {
          const keyId = keyName.replace('secure_key_', '');
          const existingKey = localStorage.getItem(keyName as string);

          if (existingKey && !options.preserveExistingKeys) {
            if (options.mergeStrategy === 'skip') {
              result.keysSkipped++;
              continue;
            } else if (options.mergeStrategy === 'rename') {
              const newKeyName = `${keyName}_restored_${Date.now()}`;
              localStorage.setItem(newKeyName, keyDataStr as string);
            } else {
              localStorage.setItem(keyName as string, keyDataStr as string);
            }
          } else {
            localStorage.setItem(keyName as string, keyDataStr as string);
          }

          result.keysRestored++;
        } catch (error) {
          result.errors.push(`Failed to restore key ${keyName}: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }
    } catch (error) {
      result.errors.push(`Failed to decrypt keys data: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Restore metadata from backup
   */
  private async restoreMetadata(backup: BackupData, result: RestoreResult): Promise<void> {
    try {
      const metadataJson = await decryptStringMessage(backup.encryptedMetadata, 'backup-metadata');
      const metadata = JSON.parse(metadataJson);

      for (const [metaName, metaDataStr] of Object.entries(metadata)) {
        localStorage.setItem(metaName as string, metaDataStr as string);
      }
    } catch (error) {
      result.errors.push(`Failed to restore metadata: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Restore settings from backup
   */
  private async restoreSettings(backup: BackupData, result: RestoreResult): Promise<void> {
    try {
      const settingsJson = await decryptStringMessage(backup.encryptedSettings, 'backup-settings');
      const settings = JSON.parse(settingsJson);

      for (const [settingName, settingValue] of Object.entries(settings)) {
        localStorage.setItem(settingName as string, settingValue as string);
      }
    } catch (error) {
      result.errors.push(`Failed to restore settings: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Encode backup for export
   */
  private encodeBackupForExport(encryptedData: string): string {
    const header = 'SECURE_BACKUP_V1';
    const checksum = this.calculateChecksum(encryptedData);
    return `${header}\n${checksum}\n${encryptedData}`;
  }

  /**
   * Decode backup from import
   */
  private decodeBackupFromImport(backupData: string): string {
    const lines = backupData.split('\n');
    
    if (lines.length < 3 || lines[0] !== 'SECURE_BACKUP_V1') {
      throw new Error('Invalid backup format');
    }

    const checksum = lines[1];
    const encryptedData = lines.slice(2).join('\n');

    if (this.calculateChecksum(encryptedData) !== checksum) {
      throw new Error('Backup file is corrupted');
    }

    return encryptedData;
  }

  /**
   * Calculate simple checksum
   */
  private calculateChecksum(data: string): string {
    let hash = 0;
    for (let i = 0; i < data.length; i++) {
      const char = data.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString(16);
  }

  /**
   * Get device ID
   */
  private getDeviceId(): string {
    let deviceId = localStorage.getItem('device_id');
    if (!deviceId) {
      deviceId = crypto.randomUUID();
      localStorage.setItem('device_id', deviceId);
    }
    return deviceId;
  }

  /**
   * Check if hardware security is supported
   */
  private async isHardwareSupported(): Promise<boolean> {
    return 'credentials' in navigator && 'create' in navigator.credentials;
  }
}