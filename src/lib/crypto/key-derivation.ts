import { argon2id } from 'argon2-browser';

interface KeyDerivationOptions {
  salt?: Uint8Array;
  iterations?: number;
  memory?: number;
  parallelism?: number;
  hashLength?: number;
}

interface DerivedKey {
  key: Uint8Array;
  salt: Uint8Array;
  options: Required<KeyDerivationOptions>;
}

export class KeyDerivation {
  private static readonly DEFAULT_OPTIONS: Required<KeyDerivationOptions> = {
    salt: new Uint8Array(32),
    iterations: 3,
    memory: 65536, // 64MB
    parallelism: 1,
    hashLength: 32
  };

  /**
   * Generate a cryptographically secure random salt
   */
  static generateSalt(length: number = 32): Uint8Array {
    return crypto.getRandomValues(new Uint8Array(length));
  }

  /**
   * Derive a key from a password using Argon2id
   */
  static async deriveKey(
    password: string,
    options: KeyDerivationOptions = {}
  ): Promise<DerivedKey> {
    const derivationOptions: Required<KeyDerivationOptions> = {
      ...this.DEFAULT_OPTIONS,
      ...options,
      salt: options.salt || this.generateSalt()
    };

    try {
      const result = await argon2id({
        pass: password,
        salt: derivationOptions.salt,
        time: derivationOptions.iterations,
        mem: derivationOptions.memory,
        parallelism: derivationOptions.parallelism,
        hashLen: derivationOptions.hashLength,
        type: 0 // Argon2id
      });

      return {
        key: result.hash,
        salt: derivationOptions.salt,
        options: derivationOptions
      };
    } catch (error) {
      throw new Error(`Key derivation failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Derive a key from a password with a known salt
   */
  static async deriveKeyWithSalt(
    password: string,
    salt: Uint8Array,
    options: Omit<KeyDerivationOptions, 'salt'> = {}
  ): Promise<Uint8Array> {
    const result = await this.deriveKey(password, { ...options, salt });
    return result.key;
  }

  /**
   * Generate a strong encryption key from a password
   */
  static async generateEncryptionKey(
    password: string,
    salt?: Uint8Array
  ): Promise<CryptoKey> {
    const derivedKey = await this.deriveKey(password, { salt });
    
    return crypto.subtle.importKey(
      'raw',
      new Uint8Array(derivedKey.key),
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );
  }

  /**
   * Verify a password against a derived key
   */
  static async verifyPassword(
    password: string,
    expectedKey: Uint8Array,
    salt: Uint8Array,
    options: Omit<KeyDerivationOptions, 'salt'> = {}
  ): Promise<boolean> {
    try {
      const derivedKey = await this.deriveKeyWithSalt(password, salt, options);
      
      // Constant-time comparison
      if (derivedKey.length !== expectedKey.length) {
        return false;
      }
      
      let result = 0;
      for (let i = 0; i < derivedKey.length; i++) {
        result |= derivedKey[i] ^ expectedKey[i];
      }
      
      return result === 0;
    } catch (error) {
      console.error('Password verification failed:', error);
      return false;
    }
  }

  /**
   * Strengthen an existing key with additional iterations
   */
  static async strengthenKey(
    key: Uint8Array,
    additionalIterations: number = 1000
  ): Promise<Uint8Array> {
    const salt = this.generateSalt();
    
    const result = await argon2id({
      pass: key,
      salt,
      time: additionalIterations,
      mem: 32768, // 32MB for strengthening
      parallelism: 1,
      hashLen: key.length,
      type: 0
    });

    return result.hash;
  }

  /**
   * Derive multiple keys from a master password
   */
  static async deriveMultipleKeys(
    password: string,
    keyCount: number,
    keyLength: number = 32,
    baseSalt?: Uint8Array
  ): Promise<{
    keys: Uint8Array[];
    masterSalt: Uint8Array;
  }> {
    const masterSalt = baseSalt || this.generateSalt();
    const keys: Uint8Array[] = [];

    for (let i = 0; i < keyCount; i++) {
      // Create unique salt for each key by combining master salt with index
      const keySalt = new Uint8Array(masterSalt.length + 4);
      keySalt.set(masterSalt);
      keySalt.set(new Uint8Array([i, i >> 8, i >> 16, i >> 24]), masterSalt.length);

      const key = await this.deriveKeyWithSalt(password, keySalt, {
        hashLength: keyLength
      });
      
      keys.push(key);
    }

    return { keys, masterSalt };
  }

  /**
   * Create a key derivation function for consistent parameters
   */
  static createKDF(options: KeyDerivationOptions = {}) {
    const kdfOptions = { ...this.DEFAULT_OPTIONS, ...options };
    
    return {
      derive: (password: string, salt?: Uint8Array) => 
        this.deriveKey(password, { ...kdfOptions, salt }),
      
      verify: (password: string, expectedKey: Uint8Array, salt: Uint8Array) =>
        this.verifyPassword(password, expectedKey, salt, kdfOptions),
        
      options: kdfOptions
    };
  }

  /**
   * Benchmark key derivation performance
   */
  static async benchmark(
    iterations: number[] = [1, 2, 3, 5],
    memoryKB: number[] = [32, 64, 128],
    testPassword: string = 'test-password-for-benchmarking'
  ): Promise<{
    results: Array<{
      iterations: number;
      memory: number;
      duration: number;
    }>;
    recommended: Required<KeyDerivationOptions>;
  }> {
    const results: Array<{
      iterations: number;
      memory: number;
      duration: number;
    }> = [];

    for (const iter of iterations) {
      for (const mem of memoryKB) {
        const start = performance.now();
        
        await this.deriveKey(testPassword, {
          iterations: iter,
          memory: mem * 1024,
          parallelism: 1,
          hashLength: 32
        });
        
        const duration = performance.now() - start;
        results.push({
          iterations: iter,
          memory: mem * 1024,
          duration
        });
      }
    }

    // Find configuration that takes ~500ms (good balance of security and UX)
    const targetDuration = 500;
    const closest = results.reduce((best, current) => 
      Math.abs(current.duration - targetDuration) < Math.abs(best.duration - targetDuration)
        ? current
        : best
    );

    return {
      results,
      recommended: {
        salt: new Uint8Array(32),
        iterations: closest.iterations,
        memory: closest.memory,
        parallelism: 1,
        hashLength: 32
      }
    };
  }
}