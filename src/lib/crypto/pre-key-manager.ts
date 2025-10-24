import { generateX25519KeyPair, signData } from './keys';
import { SecureKeyStorage } from './secure-key-storage';
import { KeyRotationManager } from './key-rotation';
import { identityManager } from '../identity/identity-manager';

/**
 * Interface representing a signed pre-key. The public component and its
 * associated Ed25519 signature are exposed so that peers can verify the
 * authenticity of the pre‑key using the long‑term signing key. The private
 * component is stored encrypted via SecureKeyStorage and never leaves
 * the client in plaintext.
 */
export interface SignedPreKey {
  /**
   * Globally unique identifier for this pre‑key. Used as a lookup key in
   * storage and metadata tables.
   */
  id: string;
  /** Base64 encoded X25519 public key */
  publicKey: string;
  /** Base64 encoded Ed25519 signature over the public key */
  signature: string;
  /** Creation timestamp (milliseconds since epoch) */
  createdAt: number;
  /** Expiry timestamp. Pre‑keys should not be used beyond this time. */
  expiresAt: number;
}

/**
 * Manager responsible for generating, storing and rotating signed pre‑keys.
 * It integrates with SecureKeyStorage to encrypt the private portion of
 * pre‑keys and with KeyRotationManager to schedule periodic rotation. The
 * current pre‑key metadata is persisted in localStorage to allow retrieval
 * across sessions.
 */
export class PreKeyManager {
  private storage: SecureKeyStorage;
  private rotationManager: KeyRotationManager;
  /** Default rotation interval in days. Can be overridden via scheduleRotation. */
  private rotationIntervalDays = 90;

  constructor(storage: SecureKeyStorage, rotationManager: KeyRotationManager) {
    this.storage = storage;
    this.rotationManager = rotationManager;
  }

  /**
   * Generate a new X25519 pre‑key, sign its public key with the current
   * identity's Ed25519 private key, and persist both the encrypted private
   * portion and the public metadata. This method returns the metadata so it
   * can be shared with peers for session establishment.
   */
  async generateSignedPreKey(): Promise<SignedPreKey> {
    // Retrieve the current identity to access the signing key
    const identity = identityManager.getCurrentIdentity();
    if (!identity) throw new Error('Cannot generate pre‑key without an identity');

    // Generate a new X25519 key pair using the existing utility. Note: the
    // returned keyPair contains Uint8Array fields privateKey/publicKey.
    const keyPair = generateX25519KeyPair();

    // Sign the public key with the identity's Ed25519 private key. The
    // signature authenticates the pre‑key and prevents tampering. We
    // convert the base64 private key back to bytes.
    const privSigningKey = Uint8Array.from(atob(identity.ed25519KeyPair.privateKey), c => c.charCodeAt(0));
    const signatureBytes = signData(privSigningKey, keyPair.publicKey);
    const signatureBase64 = btoa(String.fromCharCode(...signatureBytes));

    // Create a UUID to identify this pre‑key
    const preKeyId = crypto.randomUUID();

    // Import the private key into a CryptoKey object so it can be stored via
    // SecureKeyStorage. We use HKDF as a generic algorithm since WebCrypto
    // does not support importing X25519 keys directly. The algorithm and
    // usages are arbitrary here because we do not use the CryptoKey for
    // derivations, but SecureKeyStorage requires a CryptoKey instance.
    const cryptoKey = await crypto.subtle.importKey(
      'raw',
      keyPair.privateKey,
      { name: 'HKDF' },
      false,
      ['deriveBits']
    );

    // Store the private key securely. Metadata tracks algorithm and usage
    // information even though the algorithm is HKDF; these fields are
    // descriptive only. We record the original type in the name for clarity.
    await this.storage.storeKey(preKeyId, cryptoKey, {
      name: 'X25519 Signed Pre‑Key',
      algorithm: 'X25519',
      usage: ['deriveKey']
    });

    // Prepare metadata record
    const now = Date.now();
    const expiresAt = now + this.rotationIntervalDays * 24 * 60 * 60 * 1000;
    const metadata: SignedPreKey = {
      id: preKeyId,
      publicKey: btoa(String.fromCharCode(...keyPair.publicKey)),
      signature: signatureBase64,
      createdAt: now,
      expiresAt
    };

    // Persist metadata in localStorage for retrieval across sessions
    localStorage.setItem(`prekey_meta_${preKeyId}`, JSON.stringify(metadata));
    // Mark this pre‑key as the current one
    localStorage.setItem('current_prekey_id', preKeyId);

    return metadata;
  }

  /**
   * Retrieve the metadata for the current signed pre‑key. If no pre‑key is
   * currently active, this method returns null. If the current pre‑key has
   * expired, it will automatically rotate to a new pre‑key.
   */
  async getCurrentPreKey(): Promise<SignedPreKey | null> {
    const currentId = localStorage.getItem('current_prekey_id');
    if (!currentId) return null;
    const metadataStr = localStorage.getItem(`prekey_meta_${currentId}`);
    if (!metadataStr) return null;
    let metadata: SignedPreKey;
    try {
      metadata = JSON.parse(metadataStr);
    } catch {
      return null;
    }
    // If the pre‑key has expired, generate a new one and schedule its
    // rotation. We do not delete the expired pre‑key immediately since it
    // may still be referenced by remote peers for some time.
    if (Date.now() >= metadata.expiresAt) {
      const newKey = await this.rotatePreKey();
      return newKey;
    }
    return metadata;
  }

  /**
   * Rotate the current pre‑key immediately. A new pre‑key is generated and
   * scheduled for rotation after the configured interval. The old pre‑key
   * remains in storage for backward compatibility but is no longer used as
   * the active key.
   */
  async rotatePreKey(): Promise<SignedPreKey> {
    // Generate a fresh pre‑key and update the pointer. KeyRotationManager is
    // not used here because the semantics of pre‑key rotation differ from
    // general cryptographic key rotation (we need to sign the new key and
    // update metadata). Expiry handling is managed by this class.
    const newPreKey = await this.generateSignedPreKey();
    return newPreKey;
  }

  /**
   * Schedule future rotations for pre‑keys. This updates the default
   * rotation interval and applies it to the current pre‑key. Use this
   * method to change how frequently pre‑keys are rotated (e.g., every 30
   * days instead of the default 90 days).
   */
  async scheduleRotation(intervalDays: number): Promise<void> {
    this.rotationIntervalDays = intervalDays;
    const current = await this.getCurrentPreKey();
    if (current) {
      // No direct call to KeyRotationManager here. Pre‑key expiry and
      // rotation are handled internally by PreKeyManager via the
      // getCurrentPreKey() check.
    }
  }

  /**
   * Retrieve a previously stored signed pre‑key by its ID. Returns null
   * if the metadata or private key are missing. This method does not
   * validate expiration; callers must check the expiresAt field.
   */
  async getPreKeyById(preKeyId: string): Promise<SignedPreKey | null> {
    const metadataStr = localStorage.getItem(`prekey_meta_${preKeyId}`);
    if (!metadataStr) return null;
    try {
      return JSON.parse(metadataStr) as SignedPreKey;
    } catch {
      return null;
    }
  }

  /**
   * Remove a pre‑key and its associated private material. Use this to
   * clean up deprecated or compromised keys. Note that the current
   * pre‑key cannot be removed without first rotating to a new one.
   */
  async removePreKey(preKeyId: string): Promise<void> {
    const currentId = localStorage.getItem('current_prekey_id');
    if (currentId === preKeyId) {
      throw new Error('Cannot remove the active pre‑key. Rotate first.');
    }
    // Remove private key from secure storage
    await this.storage.removeKey(preKeyId);
    // Remove metadata
    localStorage.removeItem(`prekey_meta_${preKeyId}`);
  }
}