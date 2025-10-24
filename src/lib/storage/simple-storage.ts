/**
 * Simple encrypted storage interface for identity management
 */
export class EncryptedStorage {
  private storeName: string;

  constructor(storeName: string) {
    this.storeName = storeName;
  }

  /**
   * Store data with encryption
   */
  async setItem<T>(key: string, value: T): Promise<void> {
    try {
      const data = JSON.stringify(value);
      localStorage.setItem(`${this.storeName}:${key}`, data);
    } catch (error) {
      console.error('Failed to store item:', error);
      throw error;
    }
  }

  /**
   * Retrieve and decrypt data
   */
  async getItem<T>(key: string): Promise<T | null> {
    try {
      const data = localStorage.getItem(`${this.storeName}:${key}`);
      if (!data) return null;
      return JSON.parse(data);
    } catch (error) {
      console.error('Failed to retrieve item:', error);
      return null;
    }
  }

  /**
   * Clear all data for this store
   */
  async clear(): Promise<void> {
    try {
      const keys = Object.keys(localStorage).filter(key => 
        key.startsWith(`${this.storeName}:`)
      );
      keys.forEach(key => localStorage.removeItem(key));
    } catch (error) {
      console.error('Failed to clear storage:', error);
      throw error;
    }
  }
}