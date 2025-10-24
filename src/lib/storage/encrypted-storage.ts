import { encryptMessage, decryptMessage, generateRandomBytes, deriveKey } from '../crypto/encryption';
import { Identity } from '../crypto/keys';

const DB_NAME = 'SecureChatDB';
const DB_VERSION = 1;
const IDENTITY_STORE = 'identity';
const MESSAGES_STORE = 'messages';
const CONTACTS_STORE = 'contacts';

interface StoredMessage {
  id: string;
  conversationId: string;
  encryptedContent: string;
  timestamp: number;
  sender: string;
  type: 'text' | 'file' | 'image' | 'audio' | 'video' | 'receipt' | 'typing';
  metadata?: any;
}

interface StoredContact {
  id: string;
  name: string;
  publicKey: string;
  identityKey: string;
  verified: boolean;
  fingerprint: string;
  lastSeen?: number;
  status?: 'online' | 'away' | 'offline';
}

export class EncryptedStorage {
  private db: IDBDatabase | null = null;
  private masterKey: Uint8Array | null = null;

  /**
   * Initialize the encrypted storage
   */
  async initialize(passphrase?: string): Promise<void> {
    await this.openDatabase();
    
    if (passphrase) {
      // Derive master key from passphrase
      const salt = new TextEncoder().encode('SecureChat-Salt');
      this.masterKey = deriveKey(
        new TextEncoder().encode(passphrase),
        salt,
        'SecureChat-MasterKey',
        32
      );
    } else {
      // Generate or retrieve master key
      const storedKey = localStorage.getItem('masterKey');
      if (storedKey) {
        this.masterKey = new Uint8Array(JSON.parse(storedKey));
      } else {
        this.masterKey = generateRandomBytes(32);
        localStorage.setItem('masterKey', JSON.stringify(Array.from(this.masterKey)));
      }
    }
  }

  /**
   * Open IndexedDB database
   */
  private openDatabase(): Promise<void> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        this.db = request.result;
        resolve();
      };
      
      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        
        // Create identity store
        if (!db.objectStoreNames.contains(IDENTITY_STORE)) {
          db.createObjectStore(IDENTITY_STORE, { keyPath: 'id' });
        }
        
        // Create messages store
        if (!db.objectStoreNames.contains(MESSAGES_STORE)) {
          const messageStore = db.createObjectStore(MESSAGES_STORE, { keyPath: 'id' });
          messageStore.createIndex('conversationId', 'conversationId', { unique: false });
          messageStore.createIndex('timestamp', 'timestamp', { unique: false });
        }
        
        // Create contacts store
        if (!db.objectStoreNames.contains(CONTACTS_STORE)) {
          db.createObjectStore(CONTACTS_STORE, { keyPath: 'id' });
        }
      };
    });
  }

  /**
   * Encrypt and store identity
   */
  async storeIdentity(identity: Identity): Promise<void> {
    if (!this.db || !this.masterKey) throw new Error('Storage not initialized');
    
    const identityData = JSON.stringify(identity);
    const encrypted = await encryptMessage(
      this.masterKey,
      new TextEncoder().encode(identityData)
    );
    
    const transaction = this.db.transaction([IDENTITY_STORE], 'readwrite');
    const store = transaction.objectStore(IDENTITY_STORE);
    
    await store.put({
      id: 'main',
      encrypted: Array.from(encrypted.ciphertext),
      nonce: Array.from(encrypted.nonce),
      authTag: Array.from(encrypted.authTag)
    });
  }

  /**
   * Retrieve and decrypt identity
   */
  async getIdentity(): Promise<Identity | null> {
    if (!this.db || !this.masterKey) throw new Error('Storage not initialized');
    
    const transaction = this.db.transaction([IDENTITY_STORE], 'readonly');
    const store = transaction.objectStore(IDENTITY_STORE);
    
    const result = await new Promise((resolve, reject) => {
      const request = store.get('main');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    
    if (!result) return null;
    
    const encrypted = {
      ciphertext: new Uint8Array((result as any).encrypted),
      nonce: new Uint8Array((result as any).nonce),
      authTag: new Uint8Array((result as any).authTag)
    };
    
    const decrypted = await decryptMessage(this.masterKey, encrypted);
    const identityData = new TextDecoder().decode(decrypted);
    
    return JSON.parse(identityData);
  }

  /**
   * Store encrypted message
   */
  async storeMessage(message: StoredMessage): Promise<void> {
    if (!this.db || !this.masterKey) throw new Error('Storage not initialized');
    
    const messageData = JSON.stringify(message);
    const encrypted = await encryptMessage(
      this.masterKey,
      new TextEncoder().encode(messageData)
    );
    
    const transaction = this.db.transaction([MESSAGES_STORE], 'readwrite');
    const store = transaction.objectStore(MESSAGES_STORE);
    
    await store.put({
      id: message.id,
      conversationId: message.conversationId,
      timestamp: message.timestamp,
      encrypted: Array.from(encrypted.ciphertext),
      nonce: Array.from(encrypted.nonce),
      authTag: Array.from(encrypted.authTag)
    });
  }

  /**
   * Retrieve messages for a conversation
   */
  async getMessages(conversationId: string, limit?: number): Promise<StoredMessage[]> {
    if (!this.db || !this.masterKey) throw new Error('Storage not initialized');
    
    const transaction = this.db.transaction([MESSAGES_STORE], 'readonly');
    const store = transaction.objectStore(MESSAGES_STORE);
    const index = store.index('conversationId');
    
    const request = index.getAll(conversationId);
    const results = await new Promise<any[]>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    
    const messages: StoredMessage[] = [];
    
    for (const result of results) {
      const encrypted = {
        ciphertext: new Uint8Array(result.encrypted),
        nonce: new Uint8Array(result.nonce),
        authTag: new Uint8Array(result.authTag)
      };
      
      const decrypted = await decryptMessage(this.masterKey, encrypted);
      const messageData = new TextDecoder().decode(decrypted);
      messages.push(JSON.parse(messageData));
    }
    
    // Sort by timestamp and apply limit
    messages.sort((a, b) => a.timestamp - b.timestamp);
    return limit ? messages.slice(-limit) : messages;
  }

  /**
   * Store contact information
   */
  async storeContact(contact: StoredContact): Promise<void> {
    if (!this.db) throw new Error('Storage not initialized');
    
    const transaction = this.db.transaction([CONTACTS_STORE], 'readwrite');
    const store = transaction.objectStore(CONTACTS_STORE);
    
    await store.put(contact);
  }

  /**
   * Retrieve all contacts
   */
  async getContacts(): Promise<StoredContact[]> {
    if (!this.db) throw new Error('Storage not initialized');
    
    const transaction = this.db.transaction([CONTACTS_STORE], 'readonly');
    const store = transaction.objectStore(CONTACTS_STORE);
    
    return new Promise((resolve, reject) => {
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clear all stored data
   */
  async clearAll(): Promise<void> {
    if (!this.db) throw new Error('Storage not initialized');
    
    const transaction = this.db.transaction([IDENTITY_STORE, MESSAGES_STORE, CONTACTS_STORE], 'readwrite');
    
    await Promise.all([
      transaction.objectStore(IDENTITY_STORE).clear(),
      transaction.objectStore(MESSAGES_STORE).clear(),
      transaction.objectStore(CONTACTS_STORE).clear()
    ]);
    
    localStorage.removeItem('masterKey');
  }
}

export const encryptedStorage = new EncryptedStorage();
export type { StoredMessage, StoredContact };