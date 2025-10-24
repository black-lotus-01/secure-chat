import { ed25519 } from '@noble/curves/ed25519';
import { x25519 } from '@noble/curves/ed25519';
import { encryptMessage, decryptMessage, generateRandomBytes, deriveKey } from '../crypto/encryption';

export interface RatchetState {
  rootKey: Uint8Array;
  chainKeySend: Uint8Array;
  chainKeyReceive: Uint8Array;
  sendingEphemeralKey: Uint8Array;
  receivingEphemeralKey: Uint8Array;
  previousSendingChainLength: number;
  messageKeysSkipped: Map<string, Uint8Array>;
  sendingChainNumber: number;
  receivingChainNumber: number;
  messageNumber: number;
}

export interface EncryptedMessage {
  ciphertext: Uint8Array;
  nonce: Uint8Array;
  authTag: Uint8Array;
  ephemeralKey: Uint8Array;
  previousChainLength: number;
  messageNumber: number;
}

/**
 * X3DH Key Exchange - Establishes initial shared secret
 */
export class X3DHKeyExchange {
  /**
   * Generate initial key bundle for X3DH
   */
  static generateKeyBundle() {
    const identityKey = crypto.getRandomValues(new Uint8Array(32));
    const signedPreKey = crypto.getRandomValues(new Uint8Array(32));
    const oneTimeKey = crypto.getRandomValues(new Uint8Array(32));
    
    return {
      identityKey,
      identityPublicKey: x25519.getPublicKey(identityKey),
      signedPreKey,
      signedPreKeyPublic: x25519.getPublicKey(signedPreKey),
      oneTimeKey,
      oneTimeKeyPublic: x25519.getPublicKey(oneTimeKey)
    };
  }

  /**
   * Perform X3DH key exchange to establish shared secret
   */
  static performX3DH(
    myIdentityKey: Uint8Array,
    myEphemeralKey: Uint8Array,
    theirIdentityKey: Uint8Array,
    theirSignedPreKey: Uint8Array,
    theirOneTimeKey?: Uint8Array
  ): Uint8Array {
    // Perform 3 or 4 DH exchanges
    const dh1 = x25519.getSharedSecret(myIdentityKey, theirSignedPreKey);
    const dh2 = x25519.getSharedSecret(myEphemeralKey, theirIdentityKey);
    const dh3 = x25519.getSharedSecret(myEphemeralKey, theirSignedPreKey);
    
    let sharedSecret: Uint8Array;
    
    if (theirOneTimeKey) {
      const dh4 = x25519.getSharedSecret(myEphemeralKey, theirOneTimeKey);
      // Concatenate all DH outputs
      sharedSecret = new Uint8Array(dh1.length + dh2.length + dh3.length + dh4.length);
      sharedSecret.set(dh1, 0);
      sharedSecret.set(dh2, dh1.length);
      sharedSecret.set(dh3, dh1.length + dh2.length);
      sharedSecret.set(dh4, dh1.length + dh2.length + dh3.length);
    } else {
      // Concatenate 3 DH outputs
      sharedSecret = new Uint8Array(dh1.length + dh2.length + dh3.length);
      sharedSecret.set(dh1, 0);
      sharedSecret.set(dh2, dh1.length);
      sharedSecret.set(dh3, dh1.length + dh2.length);
    }

    // Derive root key from shared secret
    return deriveKey(sharedSecret, new Uint8Array(32), 'X3DH-RootKey', 32);
  }
}

/**
 * Double Ratchet Implementation for Forward Secrecy
 */
export class DoubleRatchet {
  private state: RatchetState;

  constructor(rootKey: Uint8Array, sendingKey?: Uint8Array, receivingKey?: Uint8Array) {
    this.state = {
      rootKey,
      chainKeySend: sendingKey || new Uint8Array(32),
      chainKeyReceive: receivingKey || new Uint8Array(32),
      sendingEphemeralKey: sendingKey || crypto.getRandomValues(new Uint8Array(32)),
      receivingEphemeralKey: receivingKey || new Uint8Array(32),
      previousSendingChainLength: 0,
      messageKeysSkipped: new Map(),
      sendingChainNumber: 0,
      receivingChainNumber: 0,
      messageNumber: 0
    };
  }

  /**
   * Encrypt a message using the double ratchet
   */
  async encrypt(plaintext: Uint8Array): Promise<EncryptedMessage> {
    // Derive message key from chain key
    const messageKey = this.deriveMessageKey(this.state.chainKeySend);
    
    // Advance chain key
    this.state.chainKeySend = this.advanceChainKey(this.state.chainKeySend);
    
    // Encrypt message
    const encrypted = await encryptMessage(messageKey, plaintext);
    
    const result: EncryptedMessage = {
      ciphertext: encrypted.ciphertext,
      nonce: encrypted.nonce,
      authTag: encrypted.authTag,
      ephemeralKey: x25519.getPublicKey(this.state.sendingEphemeralKey),
      previousChainLength: this.state.previousSendingChainLength,
      messageNumber: this.state.messageNumber++
    };

    return result;
  }

  /**
   * Decrypt a message using the double ratchet
   */
  async decrypt(encryptedMessage: EncryptedMessage): Promise<Uint8Array> {
    // Check if we need to perform DH ratchet step
    if (!this.isEqualKey(encryptedMessage.ephemeralKey, x25519.getPublicKey(this.state.receivingEphemeralKey))) {
      await this.performDHRatchetStep(encryptedMessage.ephemeralKey);
    }

    // Skip messages if necessary
    await this.skipMessageKeys(encryptedMessage.messageNumber);

    // Derive message key
    const messageKey = this.deriveMessageKey(this.state.chainKeyReceive);
    
    // Advance chain key
    this.state.chainKeyReceive = this.advanceChainKey(this.state.chainKeyReceive);

    // Decrypt message
    const decrypted = await decryptMessage(messageKey, {
      ciphertext: encryptedMessage.ciphertext,
      nonce: encryptedMessage.nonce,
      authTag: encryptedMessage.authTag
    });

    return decrypted;
  }

  /**
   * Perform DH ratchet step when receiving new ephemeral key
   */
  private async performDHRatchetStep(newEphemeralKey: Uint8Array): Promise<void> {
    // Store previous chain length
    this.state.previousSendingChainLength = this.state.messageNumber;

    // Generate new ephemeral key pair
    const newSendingKey = crypto.getRandomValues(new Uint8Array(32));
    
    // Perform DH and derive new root key and chain keys
    const dhOutput = x25519.getSharedSecret(newSendingKey, newEphemeralKey);
    
    // Key derivation for new root key and receiving chain key
    const newRootKey = deriveKey(
      new Uint8Array([...this.state.rootKey, ...dhOutput]),
      new Uint8Array(32),
      'RootKey',
      32
    );
    
    const newReceivingChainKey = deriveKey(
      new Uint8Array([...this.state.rootKey, ...dhOutput]),
      new Uint8Array(32),
      'ChainKey-Receive',
      32
    );

    // Update state
    this.state.rootKey = newRootKey;
    this.state.chainKeyReceive = newReceivingChainKey;
    this.state.receivingEphemeralKey = newEphemeralKey;
    this.state.sendingEphemeralKey = newSendingKey;
    
    // Reset message numbers for new chain
    this.state.receivingChainNumber++;
    this.state.messageNumber = 0;
  }

  /**
   * Skip message keys for out-of-order messages
   */
  private async skipMessageKeys(targetMessageNumber: number): Promise<void> {
    while (this.state.messageNumber < targetMessageNumber) {
      const messageKey = this.deriveMessageKey(this.state.chainKeyReceive);
      
      // Store skipped message key
      const keyId = `${this.state.receivingChainNumber}-${this.state.messageNumber}`;
      this.state.messageKeysSkipped.set(keyId, messageKey);
      
      // Advance chain key and message number
      this.state.chainKeyReceive = this.advanceChainKey(this.state.chainKeyReceive);
      this.state.messageNumber++;
    }
  }

  /**
   * Derive message key from chain key using HKDF
   */
  private deriveMessageKey(chainKey: Uint8Array): Uint8Array {
    return deriveKey(chainKey, new Uint8Array(32), 'MessageKey', 32);
  }

  /**
   * Advance chain key using HMAC
   */
  private advanceChainKey(chainKey: Uint8Array): Uint8Array {
    return deriveKey(chainKey, new Uint8Array(1), 'ChainKey', 32);
  }

  /**
   * Check if two keys are equal
   */
  private isEqualKey(key1: Uint8Array, key2: Uint8Array): boolean {
    if (key1.length !== key2.length) return false;
    for (let i = 0; i < key1.length; i++) {
      if (key1[i] !== key2[i]) return false;
    }
    return true;
  }

  /**
   * Export ratchet state for persistence
   */
  exportState(): any {
    return {
      rootKey: Array.from(this.state.rootKey),
      chainKeySend: Array.from(this.state.chainKeySend),
      chainKeyReceive: Array.from(this.state.chainKeyReceive),
      sendingEphemeralKey: Array.from(this.state.sendingEphemeralKey),
      receivingEphemeralKey: Array.from(this.state.receivingEphemeralKey),
      previousSendingChainLength: this.state.previousSendingChainLength,
      sendingChainNumber: this.state.sendingChainNumber,
      receivingChainNumber: this.state.receivingChainNumber,
      messageNumber: this.state.messageNumber,
      messageKeysSkipped: Object.fromEntries(
        Array.from(this.state.messageKeysSkipped.entries()).map(([k, v]) => [k, Array.from(v)])
      )
    };
  }

  /**
   * Import ratchet state from persistence
   */
  static importState(stateData: any): DoubleRatchet {
    const ratchet = new DoubleRatchet(new Uint8Array(stateData.rootKey));
    
    ratchet.state = {
      rootKey: new Uint8Array(stateData.rootKey),
      chainKeySend: new Uint8Array(stateData.chainKeySend),
      chainKeyReceive: new Uint8Array(stateData.chainKeyReceive),
      sendingEphemeralKey: new Uint8Array(stateData.sendingEphemeralKey),
      receivingEphemeralKey: new Uint8Array(stateData.receivingEphemeralKey),
      previousSendingChainLength: stateData.previousSendingChainLength,
      sendingChainNumber: stateData.sendingChainNumber,
      receivingChainNumber: stateData.receivingChainNumber,
      messageNumber: stateData.messageNumber,
      messageKeysSkipped: new Map(
        Object.entries(stateData.messageKeysSkipped || {}).map(([k, v]) => [k, new Uint8Array(v as number[])])
      )
    };
    
    return ratchet;
  }
}