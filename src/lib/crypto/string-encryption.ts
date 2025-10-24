import { encryptMessage, decryptMessage, type EncryptedMessage } from "./encryption";

/**
 * Encrypt a string message with a string key
 */
export async function encryptStringMessage(message: string, keyString: string): Promise<string> {
  const messageBytes = new TextEncoder().encode(message);
  const keyBytes = new TextEncoder().encode(keyString.padEnd(32, '0').slice(0, 32)); // Ensure 32 bytes
  
  const encrypted = await encryptMessage(keyBytes, messageBytes);
  
  // Serialize to base64 JSON
  const serialized = {
    ciphertext: Array.from(encrypted.ciphertext),
    nonce: Array.from(encrypted.nonce),
    authTag: Array.from(encrypted.authTag)
  };
  
  return btoa(JSON.stringify(serialized));
}

/**
 * Decrypt a string message with a string key
 */
export async function decryptStringMessage(encryptedString: string, keyString: string): Promise<string> {
  const keyBytes = new TextEncoder().encode(keyString.padEnd(32, '0').slice(0, 32)); // Ensure 32 bytes
  
  // Deserialize from base64 JSON
  const serialized = JSON.parse(atob(encryptedString));
  const encrypted: EncryptedMessage = {
    ciphertext: new Uint8Array(serialized.ciphertext),
    nonce: new Uint8Array(serialized.nonce),
    authTag: new Uint8Array(serialized.authTag)
  };
  
  const decryptedBytes = await decryptMessage(keyBytes, encrypted);
  return new TextDecoder().decode(decryptedBytes);
}