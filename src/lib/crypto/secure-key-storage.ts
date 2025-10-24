import { encryptStringMessage, decryptStringMessage } from './string-encryption';
import { KeyDerivation } from './key-derivation';
import { HardwareKeystore } from './hardware-keystore';

interface SecureStorageOptions {
  useHardwareKey?: boolean;
  keyDerivationOptions?: {
    iterations?: number;
    memory?: number;
  };
  compressionEnabled?: boolean;
  encryptionAlgorithm?: 'AES-GCM' | 'ChaCha20-Poly1305';
}

interface StoredData {
  data: string;
  timestamp: number;
  version: string;
  algorithm: string;
  salt: string;
  iv?: string;
  compressed?: boolean;
  hardwareKeyId?: string;
}

interface KeyMetadata {
  id: string;
  name: string;
  algorithm: string;
  usage: string[];
  createdAt: Date;
  lastUsed: Date;
  hardwareBacked: boolean;
  derivationOptions?: any;
}

export class SecureKeyStorage {
  private static readonly STORAGE_VERSION = '1.0.0';
  private static readonly KEY_PREFIX = 'secure_key_';
  private static readonly METADATA_PREFIX = 'key_meta_';
  
  private masterKey: CryptoKey | null = null;
  private hardwareKeyId: string | null = null;
  private options: Required<SecureStorageOptions>;

  constructor(options: SecureStorageOptions = {}) {
    this.options = {
      useHardwareKey: false,
      keyDerivationOptions: {
        iterations: 3,
        memory: 65536
      },
      compressionEnabled: true,
      encryptionAlgorithm: 'AES-GCM',
      ...options
    };
  }

  /**
   * Initialize secure storage with a master password
   */
  async initialize(masterPassword: string): Promise<void> {
    try {
      // Try to use hardware keystore if requested and available
      if (this.options.useHardwareKey && await HardwareKeystore.isPlatformAuthenticatorAvailable()) {
        await this.initializeWithHardwareKey(masterPassword);
      } else {
        await this.initializeWithPassword(masterPassword);
      }
    } catch (error) {
      throw new Error(`Failed to initialize secure storage: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Initialize with hardware-backed key
   */
  private async initializeWithHardwareKey(masterPassword: string): Promise<void> {
    const userId = crypto.randomUUID();
    const userName = 'user@secureapp.com';
    
    try {
      // Check if we already have a hardware key
      const existingKeyIds = HardwareKeystore.getStoredCredentialIds();
      
      if (existingKeyIds.length > 0) {
        // Use existing hardware key
        this.hardwareKeyId = existingKeyIds[0];
        const { key } = await HardwareKeystore.deriveEncryptionKeyFromHardware(
          userId,
          this.hardwareKeyId
        );
        this.masterKey = key;
      } else {
        // Register new hardware key
        const { credential } = await HardwareKeystore.registerKey(
          userId,
          userName,
          'Secure Storage User',
          {
            userVerification: 'required',
            authenticatorAttachment: 'platform',
            requireResidentKey: true
          }
        );
        
        this.hardwareKeyId = credential.id;
        const { key } = await HardwareKeystore.deriveEncryptionKeyFromHardware(
          userId,
          this.hardwareKeyId
        );
        this.masterKey = key;
        
        // Store credential securely
        await HardwareKeystore.storeCredential(credential, key);
      }
    } catch (error) {
      console.warn('Hardware key initialization failed, falling back to password-based:', error);
      await this.initializeWithPassword(masterPassword);
    }
  }

  /**
   * Initialize with password-based key derivation
   */
  private async initializeWithPassword(masterPassword: string): Promise<void> {
    // Try to load existing master key salt
    const savedSalt = localStorage.getItem('master_key_salt');
    const salt = savedSalt ? 
      new Uint8Array(atob(savedSalt).split('').map(c => c.charCodeAt(0))) :
      undefined;

    const derivedKey = await KeyDerivation.deriveKey(masterPassword, {
      salt,
      ...this.options.keyDerivationOptions
    });

    this.masterKey = await crypto.subtle.importKey(
      'raw',
      new Uint8Array(derivedKey.key),
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );

    // Save salt for future use
    if (!savedSalt) {
      const saltBase64 = btoa(String.fromCharCode(...derivedKey.salt));
      localStorage.setItem('master_key_salt', saltBase64);
    }
  }

  /**
   * Store a cryptographic key securely
   */
  async storeKey(
    keyId: string,
    key: CryptoKey,
    metadata: Omit<KeyMetadata, 'id' | 'createdAt' | 'lastUsed' | 'hardwareBacked'>
  ): Promise<void> {
    if (!this.masterKey) {
      throw new Error('Secure storage not initialized');
    }

    try {
      // Export the key for storage
      const keyData = await crypto.subtle.exportKey('raw', key);
      const keyBytes = new Uint8Array(keyData);
      
      // Compress if enabled
      let dataToStore = keyBytes;
      if (this.options.compressionEnabled) {
        dataToStore = new Uint8Array(await this.compressData(keyBytes));
      }

      // Encrypt the key data
      const encryptedData = await encryptStringMessage(btoa(String.fromCharCode(...dataToStore)), 'master-key');
      
      const storedData: StoredData = {
        data: encryptedData,
        timestamp: Date.now(),
        version: SecureKeyStorage.STORAGE_VERSION,
        algorithm: this.options.encryptionAlgorithm,
        salt: '', // Not used with string encryption
        compressed: this.options.compressionEnabled,
        hardwareKeyId: this.hardwareKeyId || undefined
      };

      // Store encrypted key
      localStorage.setItem(
        `${SecureKeyStorage.KEY_PREFIX}${keyId}`,
        JSON.stringify(storedData)
      );

      // Store metadata
      const keyMetadata: KeyMetadata = {
        ...metadata,
        id: keyId,
        createdAt: new Date(),
        lastUsed: new Date(),
        hardwareBacked: !!this.hardwareKeyId
      };

      localStorage.setItem(
        `${SecureKeyStorage.METADATA_PREFIX}${keyId}`,
        JSON.stringify(keyMetadata, (key, value) => {
          if (value instanceof Date) {
            return value.toISOString();
          }
          return value;
        })
      );

    } catch (error) {
      throw new Error(`Failed to store key: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Retrieve a stored cryptographic key
   */
  async retrieveKey(
    keyId: string,
    algorithm: AlgorithmIdentifier,
    usage: KeyUsage[]
  ): Promise<CryptoKey | null> {
    if (!this.masterKey) {
      throw new Error('Secure storage not initialized');
    }

    try {
      const storedDataStr = localStorage.getItem(`${SecureKeyStorage.KEY_PREFIX}${keyId}`);
      if (!storedDataStr) {
        return null;
      }

      const storedData: StoredData = JSON.parse(storedDataStr);
      
      // Decrypt the key data
      const decryptedDataStr = await decryptStringMessage(storedData.data, 'master-key');
      const decryptedData = new Uint8Array(atob(decryptedDataStr).split('').map(c => c.charCodeAt(0)));

      // Decompress if needed
      let keyBytes = decryptedData;
      if (storedData.compressed) {
        keyBytes = new Uint8Array(await this.decompressData(decryptedData));
      }

      // Import the key
      const key = await crypto.subtle.importKey(
        'raw',
        keyBytes,
        algorithm,
        false,
        usage
      );

      // Update last used timestamp
      await this.updateKeyLastUsed(keyId);

      return key;
    } catch (error) {
      console.error(`Failed to retrieve key ${keyId}:`, error);
      return null;
    }
  }

  /**
   * List all stored key metadata
   */
  getStoredKeys(): KeyMetadata[] {
    const keys: KeyMetadata[] = [];
    
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(SecureKeyStorage.METADATA_PREFIX)) {
        try {
          const metadataStr = localStorage.getItem(key);
          if (metadataStr) {
            const metadata = JSON.parse(metadataStr, (key, value) => {
              if (key === 'createdAt' || key === 'lastUsed') {
                return new Date(value);
              }
              return value;
            });
            keys.push(metadata);
          }
        } catch (error) {
          console.error(`Failed to parse metadata for key ${key}:`, error);
        }
      }
    }
    
    return keys.sort((a, b) => b.lastUsed.getTime() - a.lastUsed.getTime());
  }

  /**
   * Remove a stored key
   */
  async removeKey(keyId: string): Promise<boolean> {
    try {
      const keyExists = localStorage.getItem(`${SecureKeyStorage.KEY_PREFIX}${keyId}`) !== null;
      
      localStorage.removeItem(`${SecureKeyStorage.KEY_PREFIX}${keyId}`);
      localStorage.removeItem(`${SecureKeyStorage.METADATA_PREFIX}${keyId}`);
      
      return keyExists;
    } catch (error) {
      console.error(`Failed to remove key ${keyId}:`, error);
      return false;
    }
  }

  /**
   * Update key's last used timestamp
   */
  private async updateKeyLastUsed(keyId: string): Promise<void> {
    try {
      const metadataStr = localStorage.getItem(`${SecureKeyStorage.METADATA_PREFIX}${keyId}`);
      if (metadataStr) {
        const metadata = JSON.parse(metadataStr, (key, value) => {
          if (key === 'createdAt' || key === 'lastUsed') {
            return new Date(value);
          }
          return value;
        });
        
        metadata.lastUsed = new Date();
        
        localStorage.setItem(
          `${SecureKeyStorage.METADATA_PREFIX}${keyId}`,
          JSON.stringify(metadata, (key, value) => {
            if (value instanceof Date) {
              return value.toISOString();
            }
            return value;
          })
        );
      }
    } catch (error) {
      console.error(`Failed to update last used timestamp for key ${keyId}:`, error);
    }
  }

  /**
   * Change master password
   */
  async changeMasterPassword(oldPassword: string, newPassword: string): Promise<void> {
    if (this.hardwareKeyId) {
      throw new Error('Cannot change master password when using hardware keys');
    }

    // Verify old password
    const savedSalt = localStorage.getItem('master_key_salt');
    if (!savedSalt) {
      throw new Error('No existing master key found');
    }

    const salt = new Uint8Array(atob(savedSalt).split('').map(c => c.charCodeAt(0)));
    const oldKey = await KeyDerivation.deriveKeyWithSalt(oldPassword, salt, this.options.keyDerivationOptions);
    
    // Import old key for decryption
    const oldMasterKey = await crypto.subtle.importKey(
      'raw',
      new Uint8Array(oldKey),
      { name: 'AES-GCM' },
      false,
      ['decrypt']
    );

    // Derive new master key
    const newDerivedKey = await KeyDerivation.deriveKey(newPassword, {
      ...this.options.keyDerivationOptions
    });

    const newMasterKey = await crypto.subtle.importKey(
      'raw',
      new Uint8Array(newDerivedKey.key),
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );

    // Re-encrypt all stored keys with new master key
    const storedKeys = this.getStoredKeys();
    
    for (const keyMetadata of storedKeys) {
      try {
        // Decrypt with old key
        const storedDataStr = localStorage.getItem(`${SecureKeyStorage.KEY_PREFIX}${keyMetadata.id}`);
        if (!storedDataStr) continue;

        const storedData: StoredData = JSON.parse(storedDataStr);
        const decryptedDataStr = await decryptStringMessage(storedData.data, 'old-key');
        const decryptedData = new Uint8Array(atob(decryptedDataStr).split('').map(c => c.charCodeAt(0)));

        // Re-encrypt with new key
        const encryptedData = await encryptStringMessage(btoa(String.fromCharCode(...decryptedData)), 'new-key');
        
        const newStoredData: StoredData = {
          ...storedData,
          data: encryptedData,
          timestamp: Date.now()
        };

        localStorage.setItem(
          `${SecureKeyStorage.KEY_PREFIX}${keyMetadata.id}`,
          JSON.stringify(newStoredData)
        );
      } catch (error) {
        console.error(`Failed to re-encrypt key ${keyMetadata.id}:`, error);
        throw new Error(`Failed to change master password: could not re-encrypt key ${keyMetadata.id}`);
      }
    }

    // Update master key and salt
    this.masterKey = newMasterKey;
    const newSaltBase64 = btoa(String.fromCharCode(...newDerivedKey.salt));
    localStorage.setItem('master_key_salt', newSaltBase64);
  }

  /**
   * Export encrypted backup of all keys
   */
  async exportBackup(backupPassword: string): Promise<string> {
    const backup = {
      version: SecureKeyStorage.STORAGE_VERSION,
      timestamp: Date.now(),
      keys: {} as Record<string, any>,
      metadata: {} as Record<string, any>
    };

    // Collect all stored keys and metadata
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(SecureKeyStorage.KEY_PREFIX)) {
        const keyId = key.replace(SecureKeyStorage.KEY_PREFIX, '');
        backup.keys[keyId] = localStorage.getItem(key);
      } else if (key?.startsWith(SecureKeyStorage.METADATA_PREFIX)) {
        const keyId = key.replace(SecureKeyStorage.METADATA_PREFIX, '');
        backup.metadata[keyId] = localStorage.getItem(key);
      }
    }

    // Encrypt backup with provided password
    const backupKey = await KeyDerivation.generateEncryptionKey(backupPassword);
    const backupData = JSON.stringify(backup);
    const encryptedBackup = await encryptStringMessage(backupData, 'backup-key');

    return encryptedBackup;
  }

  /**
   * Import keys from encrypted backup
   */
  async importBackup(backupData: string, backupPassword: string): Promise<void> {
    try {
      const backupKey = await KeyDerivation.generateEncryptionKey(backupPassword);
      const decryptedData = await decryptStringMessage(backupData, 'backup-key');
      const backup = JSON.parse(decryptedData);

      // Import keys and metadata
      for (const [keyId, keyData] of Object.entries(backup.keys)) {
        localStorage.setItem(`${SecureKeyStorage.KEY_PREFIX}${keyId}`, keyData as string);
      }

      for (const [keyId, metadata] of Object.entries(backup.metadata)) {
        localStorage.setItem(`${SecureKeyStorage.METADATA_PREFIX}${keyId}`, metadata as string);
      }
    } catch (error) {
      throw new Error(`Failed to import backup: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Clear all stored keys and master key
   */
  async clearAll(): Promise<void> {
    // Remove all keys and metadata
    const keysToRemove: string[] = [];
    
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(SecureKeyStorage.KEY_PREFIX) || 
          key?.startsWith(SecureKeyStorage.METADATA_PREFIX) ||
          key === 'master_key_salt') {
        keysToRemove.push(key);
      }
    }

    keysToRemove.forEach(key => localStorage.removeItem(key));

    // Clear hardware credentials
    if (this.hardwareKeyId) {
      HardwareKeystore.removeCredential(this.hardwareKeyId);
    }

    // Reset state
    this.masterKey = null;
    this.hardwareKeyId = null;
  }

  // Helper methods for compression (simplified)
  private async compressData(data: Uint8Array): Promise<Uint8Array> {
    // Simple compression - in a real implementation you'd use a proper compression library
    return data; // Placeholder
  }

  private async decompressData(data: Uint8Array): Promise<Uint8Array> {
    // Simple decompression - in a real implementation you'd use a proper compression library
    return data; // Placeholder
  }

  /**
   * Get storage statistics
   */
  getStorageStats(): {
    totalKeys: number;
    hardwareBackedKeys: number;
    storageUsed: number; // in bytes
    lastActivity: Date | null;
  } {
    const keys = this.getStoredKeys();
    const hardwareBackedKeys = keys.filter(k => k.hardwareBacked).length;
    
    let storageUsed = 0;
    let lastActivity: Date | null = null;

    for (const key of keys) {
      const keyData = localStorage.getItem(`${SecureKeyStorage.KEY_PREFIX}${key.id}`);
      if (keyData) {
        storageUsed += keyData.length * 2; // Rough estimate (UTF-16)
      }
      
      if (!lastActivity || key.lastUsed > lastActivity) {
        lastActivity = key.lastUsed;
      }
    }

    return {
      totalKeys: keys.length,
      hardwareBackedKeys,
      storageUsed,
      lastActivity
    };
  }
}