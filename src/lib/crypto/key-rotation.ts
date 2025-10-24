import { SecureKeyStorage } from './secure-key-storage';
import { KeyDerivation } from './key-derivation';
import { encryptStringMessage, decryptStringMessage } from './string-encryption';

interface KeyRotationPlan {
  currentKeyId: string;
  newKeyId: string;
  rotationType: 'scheduled' | 'forced' | 'compromised';
  scheduledAt?: Date;
  reason?: string;
}

interface RotationHistory {
  id: string;
  oldKeyId: string;
  newKeyId: string;
  rotatedAt: Date;
  reason: string;
  success: boolean;
  errorMessage?: string;
}

export class KeyRotationManager {
  private storage: SecureKeyStorage;
  private rotationHistory: RotationHistory[] = [];

  constructor(storage: SecureKeyStorage) {
    this.storage = storage;
    this.loadRotationHistory();
  }

  /**
   * Schedule automatic key rotation
   */
  async scheduleKeyRotation(
    keyId: string,
    intervalDays: number = 90,
    reason: string = 'Scheduled rotation'
  ): Promise<void> {
    const scheduledAt = new Date();
    scheduledAt.setDate(scheduledAt.getDate() + intervalDays);

    const plan: KeyRotationPlan = {
      currentKeyId: keyId,
      newKeyId: crypto.randomUUID(),
      rotationType: 'scheduled',
      scheduledAt,
      reason
    };

    this.saveRotationPlan(plan);
  }

  /**
   * Rotate a cryptographic key
   */
  async rotateKey(
    keyId: string,
    algorithm: AlgorithmIdentifier,
    usage: KeyUsage[],
    reason: string = 'Manual rotation'
  ): Promise<{ success: boolean; newKeyId?: string; error?: string }> {
    try {
      // Generate new key
      const newKey = await crypto.subtle.generateKey(
        algorithm,
        false,
        usage
      );

      const newKeyId = crypto.randomUUID();

      // Get current key metadata for reference
      const storedKeys = this.storage.getStoredKeys();
      const currentKeyMeta = storedKeys.find(k => k.id === keyId);
      
      if (!currentKeyMeta) {
        throw new Error(`Key ${keyId} not found`);
      }

      // Store new key with updated metadata
      await this.storage.storeKey(newKeyId, newKey as CryptoKey, {
        name: `${currentKeyMeta.name}_rotated_${Date.now()}`,
        algorithm: currentKeyMeta.algorithm,
        usage: currentKeyMeta.usage
      });

      // Re-encrypt data with new key if applicable
      await this.reEncryptWithNewKey(keyId, newKeyId, newKey as CryptoKey);

      // Mark old key as deprecated but keep for decryption
      await this.markKeyAsDeprecated(keyId);

      // Record rotation history
      const historyEntry: RotationHistory = {
        id: crypto.randomUUID(),
        oldKeyId: keyId,
        newKeyId,
        rotatedAt: new Date(),
        reason,
        success: true
      };

      this.rotationHistory.push(historyEntry);
      this.saveRotationHistory();

      return { success: true, newKeyId };
    } catch (error) {
      const historyEntry: RotationHistory = {
        id: crypto.randomUUID(),
        oldKeyId: keyId,
        newKeyId: '',
        rotatedAt: new Date(),
        reason,
        success: false,
        errorMessage: error instanceof Error ? error.message : 'Unknown error'
      };

      this.rotationHistory.push(historyEntry);
      this.saveRotationHistory();

      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      };
    }
  }

  /**
   * Force immediate key rotation (e.g., when key is compromised)
   */
  async forceKeyRotation(
    keyId: string,
    algorithm: AlgorithmIdentifier,
    usage: KeyUsage[],
    reason: string = 'Key compromised'
  ): Promise<{ success: boolean; newKeyId?: string; error?: string }> {
    // Immediately revoke the old key
    await this.revokeKey(keyId, reason);
    
    // Perform rotation
    return this.rotateKey(keyId, algorithm, usage, reason);
  }

  /**
   * Batch rotate multiple keys
   */
  async batchRotateKeys(
    keyIds: string[],
    algorithm: AlgorithmIdentifier,
    usage: KeyUsage[],
    reason: string = 'Batch rotation'
  ): Promise<{
    successful: string[];
    failed: Array<{ keyId: string; error: string }>;
  }> {
    const successful: string[] = [];
    const failed: Array<{ keyId: string; error: string }> = [];

    for (const keyId of keyIds) {
      const result = await this.rotateKey(keyId, algorithm, usage, reason);
      
      if (result.success && result.newKeyId) {
        successful.push(result.newKeyId);
      } else {
        failed.push({ keyId, error: result.error || 'Unknown error' });
      }
    }

    return { successful, failed };
  }

  /**
   * Check for keys that need rotation
   */
  getKeysNeedingRotation(maxAgeDays: number = 90): Array<{
    keyId: string;
    age: number;
    lastRotated?: Date;
    reason: string;
  }> {
    const storedKeys = this.storage.getStoredKeys();
    const now = new Date();
    const keysNeedingRotation: Array<{
      keyId: string;
      age: number;
      lastRotated?: Date;
      reason: string;
    }> = [];

    for (const key of storedKeys) {
      const ageDays = Math.floor((now.getTime() - key.createdAt.getTime()) / (1000 * 60 * 60 * 24));
      const lastRotation = this.getLastRotationDate(key.id);

      if (ageDays > maxAgeDays) {
        keysNeedingRotation.push({
          keyId: key.id,
          age: ageDays,
          lastRotated: lastRotation,
          reason: `Key is ${ageDays} days old, exceeds ${maxAgeDays} day limit`
        });
      }
    }

    return keysNeedingRotation;
  }

  /**
   * Get rotation history for a specific key
   */
  getKeyRotationHistory(keyId: string): RotationHistory[] {
    return this.rotationHistory.filter(h => h.oldKeyId === keyId || h.newKeyId === keyId);
  }

  /**
   * Get complete rotation history
   */
  getRotationHistory(): RotationHistory[] {
    return [...this.rotationHistory].sort((a, b) => b.rotatedAt.getTime() - a.rotatedAt.getTime());
  }

  /**
   * Clean up old deprecated keys
   */
  async cleanupDeprecatedKeys(olderThanDays: number = 365): Promise<void> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

    const deprecatedKeys = this.rotationHistory
      .filter(h => h.success && h.rotatedAt < cutoffDate)
      .map(h => h.oldKeyId);

    for (const keyId of deprecatedKeys) {
      await this.storage.removeKey(keyId);
    }
  }

  /**
   * Re-encrypt data with new key (placeholder for implementation)
   */
  private async reEncryptWithNewKey(
    oldKeyId: string,
    newKeyId: string,
    newKey: CryptoKey
  ): Promise<void> {
    // This would depend on the specific application's data structures
    // For now, we just mark this as a successful operation
    console.log(`Re-encrypting data from ${oldKeyId} to ${newKeyId}`);
  }

  /**
   * Mark a key as deprecated
   */
  private async markKeyAsDeprecated(keyId: string): Promise<void> {
    // In a real implementation, you might add a "deprecated" flag to metadata
    console.log(`Marking key ${keyId} as deprecated`);
  }

  /**
   * Revoke a key immediately
   */
  private async revokeKey(keyId: string, reason: string): Promise<void> {
    console.log(`Revoking key ${keyId}: ${reason}`);
    // Implementation would depend on your key management system
  }

  /**
   * Get the last rotation date for a key
   */
  private getLastRotationDate(keyId: string): Date | undefined {
    const rotations = this.rotationHistory
      .filter(h => h.newKeyId === keyId && h.success)
      .sort((a, b) => b.rotatedAt.getTime() - a.rotatedAt.getTime());

    return rotations[0]?.rotatedAt;
  }

  /**
   * Save rotation plan to storage
   */
  private saveRotationPlan(plan: KeyRotationPlan): void {
    const plans = this.getRotationPlans();
    plans.push(plan);
    localStorage.setItem('key_rotation_plans', JSON.stringify(plans));
  }

  /**
   * Get scheduled rotation plans
   */
  private getRotationPlans(): KeyRotationPlan[] {
    try {
      const plansStr = localStorage.getItem('key_rotation_plans');
      return plansStr ? JSON.parse(plansStr) : [];
    } catch {
      return [];
    }
  }

  /**
   * Save rotation history to storage
   */
  private saveRotationHistory(): void {
    localStorage.setItem('key_rotation_history', JSON.stringify(this.rotationHistory));
  }

  /**
   * Load rotation history from storage
   */
  private loadRotationHistory(): void {
    try {
      const historyStr = localStorage.getItem('key_rotation_history');
      if (historyStr) {
        this.rotationHistory = JSON.parse(historyStr, (key, value) => {
          if (key === 'rotatedAt') {
            return new Date(value);
          }
          return value;
        });
      }
    } catch (error) {
      console.error('Failed to load rotation history:', error);
      this.rotationHistory = [];
    }
  }

  /**
   * Automatic rotation checker (should be called periodically)
   */
  async checkAndPerformScheduledRotations(): Promise<void> {
    const plans = this.getRotationPlans();
    const now = new Date();

    for (const plan of plans) {
      if (plan.scheduledAt && plan.scheduledAt <= now) {
        // Perform the rotation
        const storedKeys = this.storage.getStoredKeys();
        const keyMeta = storedKeys.find(k => k.id === plan.currentKeyId);
        
        if (keyMeta) {
          await this.rotateKey(
            plan.currentKeyId,
            { name: keyMeta.algorithm } as AlgorithmIdentifier,
            keyMeta.usage as KeyUsage[],
            plan.reason || 'Scheduled rotation'
          );
        }

        // Remove completed plan
        this.removeRotationPlan(plan.currentKeyId);
      }
    }
  }

  /**
   * Remove a rotation plan
   */
  private removeRotationPlan(keyId: string): void {
    const plans = this.getRotationPlans().filter(p => p.currentKeyId !== keyId);
    localStorage.setItem('key_rotation_plans', JSON.stringify(plans));
  }
}
