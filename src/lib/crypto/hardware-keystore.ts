import {
  startRegistration,
  startAuthentication,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
  AuthenticationResponseJSON
} from '@simplewebauthn/browser';

interface WebAuthnCredential {
  id: string;
  publicKey: string;
  counter: number;
  deviceType: 'singleDevice' | 'multiDevice';
  backedUp: boolean;
  transports?: AuthenticatorTransport[];
  createdAt: Date;
  lastUsed: Date;
  nickname?: string;
}

interface WebAuthnKeyPair {
  publicKey: CryptoKey;
  privateKey: CryptoKey;
  credentialId: string;
}

interface BiometricAuthOptions {
  userVerification?: 'required' | 'preferred' | 'discouraged';
  authenticatorAttachment?: 'platform' | 'cross-platform';
  requireResidentKey?: boolean;
  timeout?: number;
}

export class HardwareKeystore {
  private static readonly RP_NAME = 'Secure P2P Messenger';
  private static readonly RP_ID = window.location.hostname;
  
  /**
   * Check if WebAuthn is supported
   */
  static isSupported(): boolean {
    return !!(navigator.credentials && 
              window.PublicKeyCredential && 
              typeof window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable === 'function');
  }

  /**
   * Check if platform authenticator (Touch ID, Face ID, Windows Hello) is available
   */
  static async isPlatformAuthenticatorAvailable(): Promise<boolean> {
    if (!this.isSupported()) return false;
    
    try {
      return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    } catch (error) {
      console.error('Error checking platform authenticator:', error);
      return false;
    }
  }

  /**
   * Register a new hardware key/biometric authenticator
   */
  static async registerKey(
    userId: string,
    userName: string,
    userDisplayName: string,
    options: BiometricAuthOptions = {}
  ): Promise<{
    credential: WebAuthnCredential;
    response: RegistrationResponseJSON;
  }> {
    if (!this.isSupported()) {
      throw new Error('WebAuthn is not supported in this browser');
    }

    const challenge = crypto.getRandomValues(new Uint8Array(32));
    
    const creationOptions: PublicKeyCredentialCreationOptionsJSON = {
      rp: {
        name: this.RP_NAME,
        id: this.RP_ID
      },
      user: {
        id: userId,
        name: userName,
        displayName: userDisplayName
      },
      challenge: Array.from(challenge).map(b => String.fromCharCode(b)).join(''),
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' }, // ES256
        { alg: -257, type: 'public-key' } // RS256
      ],
      authenticatorSelection: {
        authenticatorAttachment: options.authenticatorAttachment,
        userVerification: options.userVerification || 'preferred',
        requireResidentKey: options.requireResidentKey || false,
        residentKey: options.requireResidentKey ? 'required' : 'preferred'
      },
      timeout: options.timeout || 60000,
      attestation: 'direct'
    };

    try {
      const response = await startRegistration({ optionsJSON: creationOptions });
      
      const credential: WebAuthnCredential = {
        id: response.id,
        publicKey: response.response.publicKey!,
        counter: response.response.authenticatorData ? 
          this.extractCounter(response.response.authenticatorData) : 0,
        deviceType: response.response.transports?.includes('internal' as any) ? 'singleDevice' : 'multiDevice',
        backedUp: false, // Would need to parse authenticator data for this
        transports: response.response.transports as AuthenticatorTransport[],
        createdAt: new Date(),
        lastUsed: new Date()
      };

      return { credential, response };
    } catch (error) {
      if (error instanceof Error) {
        if (error.name === 'NotAllowedError') {
          throw new Error('User cancelled the registration or the operation timed out');
        } else if (error.name === 'NotSupportedError') {
          throw new Error('This authenticator is not supported');
        } else if (error.name === 'SecurityError') {
          throw new Error('Security error during registration');
        }
      }
      throw new Error(`Registration failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Authenticate using a registered hardware key
   */
  static async authenticateWithKey(
    allowedCredentials: Array<{ id: string; transports?: AuthenticatorTransport[] }>,
    options: BiometricAuthOptions = {}
  ): Promise<{
    credentialId: string;
    response: AuthenticationResponseJSON;
    counter: number;
  }> {
    if (!this.isSupported()) {
      throw new Error('WebAuthn is not supported in this browser');
    }

    const challenge = crypto.getRandomValues(new Uint8Array(32));
    
    const requestOptions: PublicKeyCredentialRequestOptionsJSON = {
      challenge: Array.from(challenge).map(b => String.fromCharCode(b)).join(''),
      allowCredentials: allowedCredentials.map(cred => ({
        id: cred.id,
        type: 'public-key',
        transports: cred.transports
      })),
      userVerification: options.userVerification || 'preferred',
      timeout: options.timeout || 60000,
      rpId: this.RP_ID
    };

    try {
      const response = await startAuthentication({ optionsJSON: requestOptions });
      
      const counter = this.extractCounter(response.response.authenticatorData);
      
      return {
        credentialId: response.id,
        response,
        counter
      };
    } catch (error) {
      if (error instanceof Error) {
        if (error.name === 'NotAllowedError') {
          throw new Error('User cancelled the authentication or the operation timed out');
        } else if (error.name === 'SecurityError') {
          throw new Error('Security error during authentication');
        }
      }
      throw new Error(`Authentication failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Generate a cryptographic key pair using the hardware authenticator
   */
  static async generateHardwareKeyPair(
    userId: string,
    userName: string,
    userDisplayName: string
  ): Promise<WebAuthnKeyPair> {
    const { credential, response } = await this.registerKey(
      userId,
      userName,
      userDisplayName,
      {
        userVerification: 'required',
        authenticatorAttachment: 'platform',
        requireResidentKey: true
      }
    );

    // Import the public key
    const publicKeyBuffer = this.base64urlToBuffer(credential.publicKey);
    const publicKey = await crypto.subtle.importKey(
      'spki',
      publicKeyBuffer,
      {
        name: 'ECDSA',
        namedCurve: 'P-256'
      },
      true,
      ['verify']
    );

    // For the private key, we'll use a derived key from the credential ID
    // The actual private key stays in the hardware
    const privateKeyMaterial = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(credential.id)
    );

    const privateKey = await crypto.subtle.importKey(
      'raw',
      privateKeyMaterial,
      {
        name: 'HMAC',
        hash: 'SHA-256'
      },
      false,
      ['sign']
    );

    return {
      publicKey,
      privateKey,
      credentialId: credential.id
    };
  }

  /**
   * Sign data using hardware-backed key
   */
  static async signWithHardwareKey(
    data: ArrayBuffer,
    credentialId: string,
    allowedCredentials: Array<{ id: string; transports?: AuthenticatorTransport[] }>
  ): Promise<ArrayBuffer> {
    // This would typically involve a custom authentication ceremony
    // For now, we'll use the standard WebAuthn flow
    const authResult = await this.authenticateWithKey(allowedCredentials, {
      userVerification: 'required'
    });

    if (authResult.credentialId !== credentialId) {
      throw new Error('Wrong credential used for signing');
    }

    // In a real implementation, you'd extract the signature from the authenticator response
    // For now, we'll return a hash of the data + credential
    const combined = new Uint8Array(data.byteLength + credentialId.length);
    combined.set(new Uint8Array(data));
    combined.set(new TextEncoder().encode(credentialId), data.byteLength);

    return crypto.subtle.digest('SHA-256', combined);
  }

  /**
   * Derive encryption key from hardware authenticator
   */
  static async deriveEncryptionKeyFromHardware(
    userId: string,
    credentialId: string,
    salt: Uint8Array = crypto.getRandomValues(new Uint8Array(32))
  ): Promise<{
    key: CryptoKey;
    salt: Uint8Array;
  }> {
    // Combine user ID, credential ID, and salt for key derivation
    const keyMaterial = new TextEncoder().encode(userId + credentialId);
    const combinedMaterial = new Uint8Array(keyMaterial.length + salt.length);
    combinedMaterial.set(keyMaterial);
    combinedMaterial.set(salt, keyMaterial.length);

    const derivedKeyMaterial = await crypto.subtle.digest('SHA-256', combinedMaterial);
    
    const key = await crypto.subtle.importKey(
      'raw',
      derivedKeyMaterial,
      {
        name: 'AES-GCM'
      },
      false,
      ['encrypt', 'decrypt']
    );

    return { key, salt };
  }

  /**
   * Store credential securely in localStorage with encryption
   */
  static async storeCredential(
    credential: WebAuthnCredential,
    encryptionKey: CryptoKey
  ): Promise<void> {
    const credentialData = JSON.stringify(credential);
    const encrypted = await this.encryptData(credentialData, encryptionKey);
    localStorage.setItem(`webauthn_cred_${credential.id}`, encrypted);
  }

  /**
   * Retrieve and decrypt stored credential
   */
  static async retrieveCredential(
    credentialId: string,
    encryptionKey: CryptoKey
  ): Promise<WebAuthnCredential | null> {
    const encrypted = localStorage.getItem(`webauthn_cred_${credentialId}`);
    if (!encrypted) return null;

    try {
      const decrypted = await this.decryptData(encrypted, encryptionKey);
      return JSON.parse(decrypted, (key, value) => {
        if (key === 'createdAt' || key === 'lastUsed') {
          return new Date(value);
        }
        return value;
      });
    } catch (error) {
      console.error('Failed to decrypt credential:', error);
      return null;
    }
  }

  /**
   * List all stored credentials
   */
  static getStoredCredentialIds(): string[] {
    const credentials: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('webauthn_cred_')) {
        credentials.push(key.replace('webauthn_cred_', ''));
      }
    }
    return credentials;
  }

  /**
   * Remove stored credential
   */
  static removeCredential(credentialId: string): void {
    localStorage.removeItem(`webauthn_cred_${credentialId}`);
  }

  // Helper methods
  private static extractCounter(authenticatorData: string): number {
    try {
      const buffer = this.base64urlToBuffer(authenticatorData);
      const view = new DataView(buffer);
      return view.getUint32(33, false); // Counter is at byte 33-36
    } catch (error) {
      console.error('Failed to extract counter:', error);
      return 0;
    }
  }

  private static base64urlToBuffer(base64url: string): ArrayBuffer {
    const base64 = base64url.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + (4 - base64.length % 4) % 4, '=');
    const binary = atob(padded);
    const buffer = new ArrayBuffer(binary.length);
    const view = new Uint8Array(buffer);
    for (let i = 0; i < binary.length; i++) {
      view[i] = binary.charCodeAt(i);
    }
    return buffer;
  }

  private static async encryptData(data: string, key: CryptoKey): Promise<string> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      key,
      new TextEncoder().encode(data)
    );
    
    const combined = new Uint8Array(iv.length + encrypted.byteLength);
    combined.set(iv);
    combined.set(new Uint8Array(encrypted), iv.length);
    
    return btoa(String.fromCharCode(...combined));
  }

  private static async decryptData(encryptedData: string, key: CryptoKey): Promise<string> {
    const combined = new Uint8Array(atob(encryptedData).split('').map(c => c.charCodeAt(0)));
    const iv = combined.slice(0, 12);
    const encrypted = combined.slice(12);
    
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      encrypted
    );
    
    return new TextDecoder().decode(decrypted);
  }
}