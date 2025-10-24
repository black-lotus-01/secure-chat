import { useState, useEffect, useCallback } from 'react';
import { SecureKeyStorage } from '@/lib/crypto/secure-key-storage';
import { HardwareKeystore } from '@/lib/crypto/hardware-keystore';
import { KeyDerivation } from '@/lib/crypto/key-derivation';
import { KeyRotationManager } from '@/lib/crypto/key-rotation';
import { PreKeyManager, SignedPreKey } from '@/lib/crypto/pre-key-manager';

interface KeyStorageState {
  isInitialized: boolean;
  isHardwareBacked: boolean;
  storageStats: {
    totalKeys: number;
    hardwareBackedKeys: number;
    storageUsed: number;
    lastActivity: Date | null;
  } | null;
  error: string | null;
}

interface UseKeyStorageOptions {
  useHardwareKey?: boolean;
  autoInitialize?: boolean;
}

export function useKeyStorage(options: UseKeyStorageOptions = {}) {
  const [storage, setStorage] = useState<SecureKeyStorage | null>(null);
  const [state, setState] = useState<KeyStorageState>({
    isInitialized: false,
    isHardwareBacked: false,
    storageStats: null,
    error: null
  });

  // PreKeyManager and rotation manager instances. These are lazily created
  // after storage is initialized. They allow callers to manage signed
  // pre‑keys without directly interacting with SecureKeyStorage or
  // KeyRotationManager.
  const [preKeyManager, setPreKeyManager] = useState<PreKeyManager | null>(null);
  const [rotationManager, setRotationManager] = useState<KeyRotationManager | null>(null);

  const [isLoading, setIsLoading] = useState(false);

  // Initialize storage
  const initialize = useCallback(async (masterPassword: string) => {
    setIsLoading(true);
    setState(prev => ({ ...prev, error: null }));

    try {
      const newStorage = new SecureKeyStorage({
        useHardwareKey: options.useHardwareKey,
        compressionEnabled: true,
        encryptionAlgorithm: 'AES-GCM'
      });

      await newStorage.initialize(masterPassword);
      setStorage(newStorage);

      // Initialize rotation and pre‑key managers once storage is available. This
      // ensures that pre‑keys are stored securely and rotated on schedule.
      const rotation = new KeyRotationManager(newStorage);
      setRotationManager(rotation);
      const preKeyMgr = new PreKeyManager(newStorage, rotation);
      setPreKeyManager(preKeyMgr);
      
      const stats = newStorage.getStorageStats();
      setState({
        isInitialized: true,
        isHardwareBacked: options.useHardwareKey || false,
        storageStats: stats,
        error: null
      });

    } catch (error) {
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Failed to initialize storage'
      }));
    } finally {
      setIsLoading(false);
    }
  }, [options.useHardwareKey]);

  // Store a new key
  const storeKey = useCallback(async (
    keyId: string,
    key: CryptoKey,
    metadata: {
      name: string;
      algorithm: string;
      usage: string[];
    }
  ) => {
    if (!storage) {
      throw new Error('Storage not initialized');
    }

    try {
      await storage.storeKey(keyId, key, metadata);
      
      // Update stats
      const stats = storage.getStorageStats();
      setState(prev => ({ ...prev, storageStats: stats }));
      
      return true;
    } catch (error) {
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Failed to store key'
      }));
      return false;
    }
  }, [storage]);

  // Retrieve a key
  const retrieveKey = useCallback(async (
    keyId: string,
    algorithm: AlgorithmIdentifier,
    usage: KeyUsage[]
  ) => {
    if (!storage) {
      throw new Error('Storage not initialized');
    }

    try {
      const key = await storage.retrieveKey(keyId, algorithm, usage);
      
      if (key) {
        // Update stats
        const stats = storage.getStorageStats();
        setState(prev => ({ ...prev, storageStats: stats }));
      }
      
      return key;
    } catch (error) {
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Failed to retrieve key'
      }));
      return null;
    }
  }, [storage]);

  // Remove a key
  const removeKey = useCallback(async (keyId: string) => {
    if (!storage) {
      throw new Error('Storage not initialized');
    }

    try {
      const removed = await storage.removeKey(keyId);
      
      if (removed) {
        // Update stats
        const stats = storage.getStorageStats();
        setState(prev => ({ ...prev, storageStats: stats }));
      }
      
      return removed;
    } catch (error) {
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Failed to remove key'
      }));
      return false;
    }
  }, [storage]);

  // Get all stored keys
  const getStoredKeys = useCallback(() => {
    if (!storage) {
      return [];
    }
    return storage.getStoredKeys();
  }, [storage]);

  // Change master password
  const changeMasterPassword = useCallback(async (
    oldPassword: string,
    newPassword: string
  ) => {
    if (!storage) {
      throw new Error('Storage not initialized');
    }

    try {
      await storage.changeMasterPassword(oldPassword, newPassword);
      return true;
    } catch (error) {
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Failed to change master password'
      }));
      return false;
    }
  }, [storage]);

  // Export backup
  const exportBackup = useCallback(async (backupPassword: string) => {
    if (!storage) {
      throw new Error('Storage not initialized');
    }

    try {
      return await storage.exportBackup(backupPassword);
    } catch (error) {
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Failed to export backup'
      }));
      return null;
    }
  }, [storage]);

  /**
   * Generate a new signed pre‑key. Requires that storage and managers are
   * initialized and that an identity exists in identityManager. Returns
   * the signed pre‑key metadata or null if generation fails.
   */
  const generatePreKey = useCallback(async (): Promise<SignedPreKey | null> => {
    if (!preKeyManager) {
      console.warn('Pre‑key manager not initialized');
      return null;
    }
    try {
      const preKey = await preKeyManager.generateSignedPreKey();
      return preKey;
    } catch (error) {
      setState(prev => ({ ...prev, error: error instanceof Error ? error.message : 'Failed to generate pre‑key' }));
      return null;
    }
  }, [preKeyManager]);

  /**
   * Retrieve the current signed pre‑key. If none exists or it has expired,
   * this will generate a new one via rotation. Returns null if no
   * pre‑key can be obtained.
   */
  const getCurrentPreKey = useCallback(async (): Promise<SignedPreKey | null> => {
    if (!preKeyManager) {
      console.warn('Pre‑key manager not initialized');
      return null;
    }
    try {
      return await preKeyManager.getCurrentPreKey();
    } catch (error) {
      setState(prev => ({ ...prev, error: error instanceof Error ? error.message : 'Failed to retrieve pre‑key' }));
      return null;
    }
  }, [preKeyManager]);

  /**
   * Force rotation of the current signed pre‑key. A new pre‑key is
   * generated and set as current. Returns the new pre‑key metadata or null
   * on failure.
   */
  const rotatePreKey = useCallback(async (): Promise<SignedPreKey | null> => {
    if (!preKeyManager) {
      console.warn('Pre‑key manager not initialized');
      return null;
    }
    try {
      return await preKeyManager.rotatePreKey();
    } catch (error) {
      setState(prev => ({ ...prev, error: error instanceof Error ? error.message : 'Failed to rotate pre‑key' }));
      return null;
    }
  }, [preKeyManager]);

  /**
   * Adjust the rotation schedule for signed pre‑keys. This updates the
   * interval for future rotations (in days) and reschedules the current
   * pre‑key accordingly.
   */
  const schedulePreKeyRotation = useCallback(async (intervalDays: number) => {
    if (!preKeyManager) {
      console.warn('Pre‑key manager not initialized');
      return;
    }
    try {
      await preKeyManager.scheduleRotation(intervalDays);
    } catch (error) {
      setState(prev => ({ ...prev, error: error instanceof Error ? error.message : 'Failed to schedule pre‑key rotation' }));
    }
  }, [preKeyManager]);

  /**
   * Remove a specific signed pre‑key by its ID. The active pre‑key cannot
   * be removed. If removal succeeds, it updates the underlying storage
   * statistics. Useful for cleaning up deprecated keys.
   */
  const removePreKey = useCallback(async (preKeyId: string) => {
    if (!preKeyManager) {
      console.warn('Pre‑key manager not initialized');
      return false;
    }
    try {
      await preKeyManager.removePreKey(preKeyId);
      // Update storage stats after removal
      if (storage) {
        const stats = storage.getStorageStats();
        setState(prev => ({ ...prev, storageStats: stats }));
      }
      return true;
    } catch (error) {
      setState(prev => ({ ...prev, error: error instanceof Error ? error.message : 'Failed to remove pre‑key' }));
      return false;
    }
  }, [preKeyManager, storage]);

  // Periodically run scheduled key rotations. When a rotation manager is
  // available, set up an interval to check for due rotations every hour.
  useEffect(() => {
    if (!rotationManager) return;
    // Define the handler
    const interval = setInterval(async () => {
      try {
        await rotationManager.checkAndPerformScheduledRotations();
        // Optionally clean up deprecated keys older than a year
        await rotationManager.cleanupDeprecatedKeys();
      } catch (err) {
        console.error('Rotation scheduler error:', err);
      }
    }, 60 * 60 * 1000); // every hour
    return () => clearInterval(interval);
  }, [rotationManager]);

  // Import backup
  const importBackup = useCallback(async (
    backupData: string,
    backupPassword: string
  ) => {
    if (!storage) {
      throw new Error('Storage not initialized');
    }

    try {
      await storage.importBackup(backupData, backupPassword);
      
      // Update stats
      const stats = storage.getStorageStats();
      setState(prev => ({ ...prev, storageStats: stats }));
      
      return true;
    } catch (error) {
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Failed to import backup'
      }));
      return false;
    }
  }, [storage]);

  // Clear all data
  const clearAll = useCallback(async () => {
    if (!storage) {
      return;
    }

    try {
      await storage.clearAll();
      setStorage(null);
      setState({
        isInitialized: false,
        isHardwareBacked: false,
        storageStats: null,
        error: null
      });
    } catch (error) {
      setState(prev => ({
        ...prev,
        error: error instanceof Error ? error.message : 'Failed to clear storage'
      }));
    }
  }, [storage]);

  // Clear error
  const clearError = useCallback(() => {
    setState(prev => ({ ...prev, error: null }));
  }, []);

  // Check if hardware authentication is available
  const [isHardwareAvailable, setIsHardwareAvailable] = useState(false);

  useEffect(() => {
    const checkHardwareAvailability = async () => {
      const available = await HardwareKeystore.isPlatformAuthenticatorAvailable();
      setIsHardwareAvailable(available);
    };

    checkHardwareAvailability();
  }, []);

  return {
    // State
    ...state,
    isLoading,
    isHardwareAvailable,

    // Actions
    initialize,
    storeKey,
    retrieveKey,
    removeKey,
    getStoredKeys,
    changeMasterPassword,
    exportBackup,
    importBackup,
    clearAll,
    clearError,

    // Pre‑key management
    generatePreKey,
    getCurrentPreKey,
    rotatePreKey,
    schedulePreKeyRotation,
    removePreKey,

    // Utilities
    storage
  };
}

// Additional hook for key derivation utilities
export function useKeyDerivation() {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const deriveKey = useCallback(async (
    password: string,
    options?: {
      salt?: Uint8Array;
      iterations?: number;
      memory?: number;
    }
  ) => {
    setIsLoading(true);
    setError(null);

    try {
      const result = await KeyDerivation.deriveKey(password, options);
      return result;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Key derivation failed';
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const generateEncryptionKey = useCallback(async (
    password: string,
    salt?: Uint8Array
  ) => {
    setIsLoading(true);
    setError(null);

    try {
      const key = await KeyDerivation.generateEncryptionKey(password, salt);
      return key;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Key generation failed';
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const verifyPassword = useCallback(async (
    password: string,
    expectedKey: Uint8Array,
    salt: Uint8Array,
    options?: {
      iterations?: number;
      memory?: number;
    }
  ) => {
    setIsLoading(true);
    setError(null);

    try {
      const isValid = await KeyDerivation.verifyPassword(
        password,
        expectedKey,
        salt,
        options
      );
      return isValid;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Password verification failed';
      setError(errorMessage);
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  const benchmark = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const results = await KeyDerivation.benchmark();
      return results;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Benchmark failed';
      setError(errorMessage);
      throw new Error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  return {
    isLoading,
    error,
    deriveKey,
    generateEncryptionKey,
    verifyPassword,
    benchmark,
    clearError
  };
}