import { generateKeyPair, generateFingerprint, deriveSharedSecret } from '../crypto/keys';
import { EncryptedStorage } from '../storage/simple-storage';
import { generateId } from '../utils/id';

export interface Identity {
  id: string;
  displayName: string;
  ed25519KeyPair: {
    publicKey: string;
    privateKey: string;
  };
  x25519KeyPair: {
    publicKey: string;
    privateKey: string;
  };
  fingerprint: string;
  createdAt: number;
}

export interface Contact {
  id: string;
  displayName: string;
  ed25519PublicKey: string;
  x25519PublicKey: string;
  fingerprint: string;
  verified: boolean;
  lastSeen?: number;
  addedAt: number;
}

class IdentityManager {
  private storage: EncryptedStorage;
  private currentIdentity: Identity | null = null;

  constructor() {
    this.storage = new EncryptedStorage('identity-store');
  }

  /**
   * Generate a new identity with Ed25519 and X25519 key pairs
   */
  async generateIdentity(displayName: string): Promise<Identity> {
    // Generate Ed25519 key pair for signing
    const ed25519KeyPair = await generateKeyPair('Ed25519');
    
    // Generate X25519 key pair for ECDH
    const x25519KeyPair = await generateKeyPair('X25519');
    
    // Generate fingerprint from Ed25519 public key
    const fingerprint = await generateFingerprint(ed25519KeyPair.publicKey);
    
    const identity: Identity = {
      id: generateId(),
      displayName,
      ed25519KeyPair: {
        publicKey: ed25519KeyPair.publicKey,
        privateKey: ed25519KeyPair.privateKey
      },
      x25519KeyPair: {
        publicKey: x25519KeyPair.publicKey,
        privateKey: x25519KeyPair.privateKey
      },
      fingerprint,
      createdAt: Date.now()
    };

    // Store identity securely
    await this.storage.setItem('current-identity', identity);
    this.currentIdentity = identity;

    console.log('Generated new identity:', {
      id: identity.id,
      displayName: identity.displayName,
      fingerprint: identity.fingerprint
    });

    return identity;
  }

  /**
   * Load existing identity from storage
   */
  async loadIdentity(): Promise<Identity | null> {
    try {
      const identity = await this.storage.getItem<Identity>('current-identity');
      this.currentIdentity = identity;
      return identity;
    } catch (error) {
      console.error('Failed to load identity:', error);
      return null;
    }
  }

  /**
   * Get current identity
   */
  getCurrentIdentity(): Identity | null {
    return this.currentIdentity;
  }

  /**
   * Export identity for QR code sharing (public keys only)
   */
  exportPublicIdentity(): {
    displayName: string;
    ed25519PublicKey: string;
    x25519PublicKey: string;
    fingerprint: string;
  } | null {
    if (!this.currentIdentity) return null;

    return {
      displayName: this.currentIdentity.displayName,
      ed25519PublicKey: this.currentIdentity.ed25519KeyPair.publicKey,
      x25519PublicKey: this.currentIdentity.x25519KeyPair.publicKey,
      fingerprint: this.currentIdentity.fingerprint
    };
  }

  /**
   * Add a contact from scanned QR code data
   */
  async addContact(contactData: {
    displayName: string;
    ed25519PublicKey: string;
    x25519PublicKey: string;
    fingerprint: string;
  }): Promise<Contact> {
    const contact: Contact = {
      id: generateId(),
      displayName: contactData.displayName,
      ed25519PublicKey: contactData.ed25519PublicKey,
      x25519PublicKey: contactData.x25519PublicKey,
      fingerprint: contactData.fingerprint,
      verified: false, // Will be verified through SAS
      addedAt: Date.now()
    };

    // Store contact
    const contacts = await this.getContacts();
    contacts.push(contact);
    await this.storage.setItem('contacts', contacts);

    return contact;
  }

  /**
   * Get all contacts
   */
  async getContacts(): Promise<Contact[]> {
    try {
      return await this.storage.getItem<Contact[]>('contacts') || [];
    } catch (error) {
      console.error('Failed to load contacts:', error);
      return [];
    }
  }

  /**
   * Mark contact as verified
   */
  async verifyContact(contactId: string): Promise<void> {
    const contacts = await this.getContacts();
    const contactIndex = contacts.findIndex(c => c.id === contactId);
    
    if (contactIndex !== -1) {
      contacts[contactIndex].verified = true;
      await this.storage.setItem('contacts', contacts);
    }
  }

  /**
   * Get contact by ID
   */
  async getContact(contactId: string): Promise<Contact | null> {
    const contacts = await this.getContacts();
    return contacts.find(c => c.id === contactId) || null;
  }

  /**
   * Delete identity and all data
   */
  async deleteIdentity(): Promise<void> {
    await this.storage.clear();
    this.currentIdentity = null;
  }

  /**
   * Generate shared secret with a contact
   */
  async generateSharedSecret(contactId: string): Promise<string | null> {
    if (!this.currentIdentity) return null;
    
    const contact = await this.getContact(contactId);
    if (!contact) return null;

    return deriveSharedSecret(
      this.currentIdentity.x25519KeyPair.privateKey,
      contact.x25519PublicKey
    );
  }
}

// Singleton instance
export const identityManager = new IdentityManager();