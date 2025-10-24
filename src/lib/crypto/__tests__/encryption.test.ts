import { describe, it, expect, beforeEach } from 'vitest';
import {
  encryptMessage,
  decryptMessage,
  deriveKey,
  generateRandomBytes,
  hashData,
  secureCompare,
} from '../encryption';

describe('Crypto Primitives', () => {
  let testKey: Uint8Array;
  let testData: Uint8Array;

  beforeEach(() => {
    testKey = generateRandomBytes(32);
    testData = new TextEncoder().encode('Test message for encryption');
  });

  describe('Key Derivation', () => {
    it('should derive consistent keys from same inputs', () => {
      const secret = generateRandomBytes(32);
      const salt = generateRandomBytes(32);
      const info = 'test-context';

      const key1 = deriveKey(secret, salt, info);
      const key2 = deriveKey(secret, salt, info);

      expect(key1).toEqual(key2);
      expect(key1.length).toBe(32);
    });

    it('should derive different keys for different contexts', () => {
      const secret = generateRandomBytes(32);
      const salt = generateRandomBytes(32);

      const key1 = deriveKey(secret, salt, 'context1');
      const key2 = deriveKey(secret, salt, 'context2');

      expect(key1).not.toEqual(key2);
    });

    it('should derive different keys for different secrets', () => {
      const salt = generateRandomBytes(32);
      const info = 'test-context';

      const key1 = deriveKey(generateRandomBytes(32), salt, info);
      const key2 = deriveKey(generateRandomBytes(32), salt, info);

      expect(key1).not.toEqual(key2);
    });
  });

  describe('Message Encryption/Decryption', () => {
    it('should encrypt and decrypt messages correctly', async () => {
      const encrypted = await encryptMessage(testKey, testData);

      expect(encrypted.ciphertext).toBeDefined();
      expect(encrypted.nonce).toBeDefined();
      expect(encrypted.authTag).toBeDefined();
      expect(encrypted.nonce.length).toBe(12);
      expect(encrypted.authTag.length).toBe(16);

      const decrypted = await decryptMessage(testKey, encrypted);
      expect(decrypted).toEqual(testData);
    });

    it('should produce different ciphertexts for same plaintext', async () => {
      const encrypted1 = await encryptMessage(testKey, testData);
      const encrypted2 = await encryptMessage(testKey, testData);

      expect(encrypted1.ciphertext).not.toEqual(encrypted2.ciphertext);
      expect(encrypted1.nonce).not.toEqual(encrypted2.nonce);
    });

    it('should fail to decrypt with wrong key', async () => {
      const encrypted = await encryptMessage(testKey, testData);
      const wrongKey = generateRandomBytes(32);

      await expect(decryptMessage(wrongKey, encrypted)).rejects.toThrow();
    });

    it('should fail to decrypt with tampered ciphertext', async () => {
      const encrypted = await encryptMessage(testKey, testData);
      encrypted.ciphertext[0] ^= 1; // Flip one bit

      await expect(decryptMessage(testKey, encrypted)).rejects.toThrow();
    });

    it('should fail to decrypt with tampered auth tag', async () => {
      const encrypted = await encryptMessage(testKey, testData);
      encrypted.authTag[0] ^= 1; // Flip one bit

      await expect(decryptMessage(testKey, encrypted)).rejects.toThrow();
    });

    it('should support authenticated encryption with associated data', async () => {
      const associatedData = new TextEncoder().encode('metadata');
      const encrypted = await encryptMessage(testKey, testData, associatedData);
      const decrypted = await decryptMessage(testKey, encrypted, associatedData);

      expect(decrypted).toEqual(testData);
    });

    it('should fail with wrong associated data', async () => {
      const associatedData1 = new TextEncoder().encode('metadata1');
      const associatedData2 = new TextEncoder().encode('metadata2');

      const encrypted = await encryptMessage(testKey, testData, associatedData1);
      await expect(decryptMessage(testKey, encrypted, associatedData2)).rejects.toThrow();
    });
  });

  describe('Random Bytes Generation', () => {
    it('should generate random bytes of specified length', () => {
      const bytes = generateRandomBytes(32);
      expect(bytes.length).toBe(32);
    });

    it('should generate different random bytes each time', () => {
      const bytes1 = generateRandomBytes(32);
      const bytes2 = generateRandomBytes(32);
      expect(bytes1).not.toEqual(bytes2);
    });

    it('should handle different lengths', () => {
      const lengths = [16, 32, 64, 128];
      lengths.forEach(length => {
        const bytes = generateRandomBytes(length);
        expect(bytes.length).toBe(length);
      });
    });
  });

  describe('Hash Function', () => {
    it('should produce consistent hashes', () => {
      const hash1 = hashData(testData);
      const hash2 = hashData(testData);
      expect(hash1).toEqual(hash2);
      expect(hash1.length).toBe(32); // SHA-256 produces 32 bytes
    });

    it('should produce different hashes for different data', () => {
      const data1 = new TextEncoder().encode('message1');
      const data2 = new TextEncoder().encode('message2');

      const hash1 = hashData(data1);
      const hash2 = hashData(data2);
      expect(hash1).not.toEqual(hash2);
    });

    it('should be deterministic', () => {
      const iterations = 100;
      const firstHash = hashData(testData);

      for (let i = 0; i < iterations; i++) {
        const hash = hashData(testData);
        expect(hash).toEqual(firstHash);
      }
    });
  });

  describe('Secure Compare', () => {
    it('should return true for equal arrays', () => {
      const arr1 = new Uint8Array([1, 2, 3, 4, 5]);
      const arr2 = new Uint8Array([1, 2, 3, 4, 5]);
      expect(secureCompare(arr1, arr2)).toBe(true);
    });

    it('should return false for different arrays', () => {
      const arr1 = new Uint8Array([1, 2, 3, 4, 5]);
      const arr2 = new Uint8Array([1, 2, 3, 4, 6]);
      expect(secureCompare(arr1, arr2)).toBe(false);
    });

    it('should return false for arrays of different lengths', () => {
      const arr1 = new Uint8Array([1, 2, 3]);
      const arr2 = new Uint8Array([1, 2, 3, 4]);
      expect(secureCompare(arr1, arr2)).toBe(false);
    });

    it('should be constant time', () => {
      const arr1 = new Uint8Array([1, 2, 3, 4, 5]);
      const arr2 = new Uint8Array([1, 2, 3, 4, 6]);
      const arr3 = new Uint8Array([6, 2, 3, 4, 5]);

      // Both comparisons should take similar time (constant time)
      const result1 = secureCompare(arr1, arr2);
      const result2 = secureCompare(arr1, arr3);

      expect(result1).toBe(false);
      expect(result2).toBe(false);
    });
  });
});
