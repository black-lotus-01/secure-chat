import { ed25519 } from '@noble/curves/ed25519';
import { x25519 } from '@noble/curves/ed25519';
import { randomBytes } from '@noble/ciphers/utils';

// Browser-compatible base64 conversion utilities
function uint8ArrayToBase64(uint8Array: Uint8Array): string {
  return btoa(String.fromCharCode(...uint8Array));
}

function base64ToUint8Array(base64: string): Uint8Array {
  return new Uint8Array(atob(base64).split('').map(char => char.charCodeAt(0)));
}

// Export compatible functions for identity manager
export function generateKeyPair(type: 'Ed25519' | 'X25519'): Promise<{ publicKey: string; privateKey: string }> {
  if (type === 'Ed25519') {
    const keyPair = generateSigningKeyPair();
    return Promise.resolve({
      publicKey: uint8ArrayToBase64(keyPair.publicKey),
      privateKey: uint8ArrayToBase64(keyPair.privateKey)
    });
  } else {
    const keyPair = generateX25519KeyPair();
    return Promise.resolve({
      publicKey: uint8ArrayToBase64(keyPair.publicKey),
      privateKey: uint8ArrayToBase64(keyPair.privateKey)
    });
  }
}

export function deriveSharedSecret(privateKey: string, publicKey: string): string {
  const privKeyBytes = base64ToUint8Array(privateKey);
  const pubKeyBytes = base64ToUint8Array(publicKey);
  const sharedSecret = x25519.getSharedSecret(privKeyBytes, pubKeyBytes);
  return uint8ArrayToBase64(sharedSecret);
}

export interface KeyPair {
  privateKey: Uint8Array;
  publicKey: Uint8Array;
}

export interface Identity {
  signingKey: KeyPair;
  identityKey: KeyPair;
  preKey: KeyPair;
  oneTimeKeys: KeyPair[];
  fingerprint: string;
}

/**
 * Generate Ed25519 signing key pair
 */
export function generateSigningKeyPair(): KeyPair {
  const privateKey = ed25519.utils.randomSecretKey();
  const publicKey = ed25519.getPublicKey(privateKey);
  
  return {
    privateKey,
    publicKey
  };
}

/**
 * Generate X25519 key pair for ECDH
 */
export function generateX25519KeyPair(): KeyPair {
  const privateKey = randomBytes(32);
  const publicKey = x25519.getPublicKey(privateKey);
  
  return {
    privateKey,
    publicKey
  };
}

/**
 * Generate a complete identity with all required keys
 */
export async function generateIdentity(): Promise<Identity> {
  const signingKey = generateSigningKeyPair();
  const identityKey = generateX25519KeyPair();
  const preKey = generateX25519KeyPair();
  
  // Generate 100 one-time keys initially
  const oneTimeKeys: KeyPair[] = [];
  for (let i = 0; i < 100; i++) {
    oneTimeKeys.push(generateX25519KeyPair());
  }
  
  const fingerprint = await generateFingerprintLegacy(signingKey.publicKey, identityKey.publicKey);
  
  return {
    signingKey,
    identityKey,
    preKey,
    oneTimeKeys,
    fingerprint
  };
}

/**
 * Generate a deterministic fingerprint from base64 public key
 */
export function generateFingerprint(publicKey: string): Promise<string> {
  const keyBytes = base64ToUint8Array(publicKey);
  return crypto.subtle.digest('SHA-256', new Uint8Array(keyBytes)).then(hash => {
    const hashArray = new Uint8Array(hash);
    let fingerprint = '';
    for (let i = 0; i < 20; i += 4) {
      if (i > 0) fingerprint += ' ';
      fingerprint += Array.from(hashArray.slice(i, i + 4))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
    }
    return fingerprint;
  });
}

/**
 * Generate a deterministic fingerprint from public keys (legacy)
 */
export async function generateFingerprintLegacy(signingPublicKey: Uint8Array, identityPublicKey: Uint8Array): Promise<string> {
  const combined = new Uint8Array(signingPublicKey.length + identityPublicKey.length);
  combined.set(signingPublicKey);
  combined.set(identityPublicKey, signingPublicKey.length);
  
  // Create SHA-256 hash of combined keys
  const hash = await crypto.subtle.digest('SHA-256', combined);
  const hashArray = new Uint8Array(hash);
  
  // Convert to human-readable format (5 groups of 4 hex digits)
  let fingerprint = '';
  for (let i = 0; i < 20; i += 4) {
    if (i > 0) fingerprint += ' ';
    fingerprint += Array.from(hashArray.slice(i, i + 4))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  }
  return fingerprint;
}

/**
 * Sign data with Ed25519 private key
 */
export function signData(privateKey: Uint8Array, data: Uint8Array): Uint8Array {
  return ed25519.sign(data, privateKey);
}

/**
 * Verify Ed25519 signature
 */
export function verifySignature(publicKey: Uint8Array, signature: Uint8Array, data: Uint8Array): boolean {
  return ed25519.verify(signature, data, publicKey);
}

/**
 * Perform X25519 ECDH key exchange
 */
export function performECDH(privateKey: Uint8Array, publicKey: Uint8Array): Uint8Array {
  return x25519.getSharedSecret(privateKey, publicKey);
}

/**
 * Export identity to JSON (for backup purposes)
 */
export function exportIdentity(identity: Identity): string {
  const exportData = {
    signingKey: {
      privateKey: Array.from(identity.signingKey.privateKey),
      publicKey: Array.from(identity.signingKey.publicKey)
    },
    identityKey: {
      privateKey: Array.from(identity.identityKey.privateKey),
      publicKey: Array.from(identity.identityKey.publicKey)
    },
    preKey: {
      privateKey: Array.from(identity.preKey.privateKey),
      publicKey: Array.from(identity.preKey.publicKey)
    },
    oneTimeKeys: identity.oneTimeKeys.map(key => ({
      privateKey: Array.from(key.privateKey),
      publicKey: Array.from(key.publicKey)
    })),
    fingerprint: identity.fingerprint
  };
  
  return JSON.stringify(exportData);
}

/**
 * Import identity from JSON
 */
export function importIdentity(jsonData: string): Identity {
  const data = JSON.parse(jsonData);
  
  return {
    signingKey: {
      privateKey: new Uint8Array(data.signingKey.privateKey),
      publicKey: new Uint8Array(data.signingKey.publicKey)
    },
    identityKey: {
      privateKey: new Uint8Array(data.identityKey.privateKey),
      publicKey: new Uint8Array(data.identityKey.publicKey)
    },
    preKey: {
      privateKey: new Uint8Array(data.preKey.privateKey),
      publicKey: new Uint8Array(data.preKey.publicKey)
    },
    oneTimeKeys: data.oneTimeKeys.map((key: any) => ({
      privateKey: new Uint8Array(key.privateKey),
      publicKey: new Uint8Array(key.publicKey)
    })),
    fingerprint: data.fingerprint
  };
}