import { randomBytes } from '@noble/ciphers/utils';
import { sha256 } from '@noble/hashes/sha2';
import { hkdf } from '@noble/hashes/hkdf';

export interface EncryptedMessage {
  ciphertext: Uint8Array;
  nonce: Uint8Array;
  authTag: Uint8Array;
}

/**
 * Derive key using HKDF-SHA256
 */
export function deriveKey(secret: Uint8Array, salt: Uint8Array, info: string, length: number = 32): Uint8Array {
  return hkdf(sha256, secret, salt, new TextEncoder().encode(info), length);
}

/**
 * Encrypt message using AES-256-GCM
 */
export async function encryptMessage(key: Uint8Array, plaintext: Uint8Array, associatedData?: Uint8Array): Promise<EncryptedMessage> {
  const nonce = randomBytes(12);
  
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    new Uint8Array(key),
    { name: 'AES-GCM' },
    false,
    ['encrypt']
  );
  
  const encrypted = await crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: new Uint8Array(nonce),
      additionalData: associatedData ? new Uint8Array(associatedData) : undefined
    },
    cryptoKey,
    new Uint8Array(plaintext)
  );
  
  const encryptedArray = new Uint8Array(encrypted);
  const ciphertext = encryptedArray.slice(0, -16);
  const authTag = encryptedArray.slice(-16);
  
  return {
    ciphertext,
    nonce,
    authTag
  };
}

/**
 * Decrypt message using AES-256-GCM
 */
export async function decryptMessage(key: Uint8Array, encrypted: EncryptedMessage, associatedData?: Uint8Array): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    new Uint8Array(key),
    { name: 'AES-GCM' },
    false,
    ['decrypt']
  );
  
  const ciphertextWithTag = new Uint8Array(encrypted.ciphertext.length + encrypted.authTag.length);
  ciphertextWithTag.set(encrypted.ciphertext);
  ciphertextWithTag.set(encrypted.authTag, encrypted.ciphertext.length);
  
  const decrypted = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: new Uint8Array(encrypted.nonce),
      additionalData: associatedData ? new Uint8Array(associatedData) : undefined
    },
    cryptoKey,
    ciphertextWithTag
  );
  
  return new Uint8Array(decrypted);
}

/**
 * Generate random bytes
 */
export function generateRandomBytes(length: number): Uint8Array {
  return randomBytes(length);
}

/**
 * Hash data using SHA-256
 */
export function hashData(data: Uint8Array): Uint8Array {
  return sha256(data);
}

/**
 * Secure compare two byte arrays (constant time)
 */
export function secureCompare(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a[i] ^ b[i];
  }
  
  return result === 0;
}