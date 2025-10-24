# SecureChat P2P E2EE - Security Documentation

## Table of Contents
1. [Security Overview](#security-overview)
2. [Threat Model](#threat-model)
3. [Cryptographic Protocols](#cryptographic-protocols)
4. [Implementation Details](#implementation-details)
5. [Security Features](#security-features)
6. [Audit & Penetration Testing](#audit--penetration-testing)
7. [Vulnerability Disclosure](#vulnerability-disclosure)
8. [Security Checklist](#security-checklist)

## Security Overview

SecureChat implements end-to-end encryption (E2EE) using industry-standard cryptographic protocols to ensure message confidentiality, integrity, and authenticity.

### Security Goals

1. **Confidentiality**: Only intended recipients can read messages
2. **Integrity**: Messages cannot be tampered with undetected
3. **Authenticity**: Verify sender identity
4. **Forward Secrecy**: Compromised keys don't reveal past messages
5. **Post-Compromise Security**: Recovery after key compromise
6. **Metadata Minimization**: Minimize exposure of communication patterns

### Security Properties

- **End-to-End Encryption**: Messages encrypted on sender device, decrypted only on recipient device
- **Perfect Forward Secrecy**: Each message encrypted with unique ephemeral key
- **Post-Compromise Security**: Automatic key rotation limits damage from compromise
- **Deniability**: Messages are repudiable (no cryptographic proof of authorship)
- **Zero-Knowledge Server**: Relay cannot read messages or identify senders/recipients

## Threat Model

### Adversaries Considered

#### 1. Network Adversary (Passive)
**Capabilities**:
- Observe all network traffic
- Correlate connections
- Perform timing analysis

**Mitigations**:
- End-to-end encryption
- Message padding
- Traffic batching
- Tor/VPN integration (future)

#### 2. Network Adversary (Active)
**Capabilities**:
- Man-in-the-middle attacks
- Message injection/modification
- Connection disruption

**Mitigations**:
- Authenticated encryption
- Fingerprint verification
- Key continuity checks
- Certificate pinning (relay)

#### 3. Relay Server (Honest-But-Curious)
**Capabilities**:
- Store encrypted messages temporarily
- Observe connection patterns
- Timing analysis

**Mitigations**:
- End-to-end encryption (relay cannot decrypt)
- Message padding (obscures lengths)
- Batching (obscures timing)
- Content-addressed storage (no sender info)

#### 4. Device Compromise
**Capabilities**:
- Access to device storage
- Keylogging
- Screen recording
- Memory inspection

**Mitigations**:
- Encrypted storage
- Hardware keystore integration
- Screen security (prevent screenshots)
- Memory zeroing after use
- Regular key rotation

#### 5. Malicious Contact
**Capabilities**:
- Screenshot messages
- Forward messages
- Social engineering

**Mitigations**:
- Delete-for-everyone feature
- Screenshot detection (mobile)
- Fingerprint verification
- Warning for unverified contacts

### Out of Scope

The following are explicitly **NOT** protected against:
- Physical device access with unlocked device
- Compromised operating system or browser
- Hardware keyloggers or hidden cameras
- Social engineering of end users
- Legal demands for data (we have no plaintext data to provide)

## Cryptographic Protocols

### X3DH (Extended Triple Diffie-Hellman)

Used for initial key agreement between devices.

#### Key Types

1. **Identity Key Pair** (IK_A, IK_B)
   - Algorithm: Ed25519
   - Purpose: Long-term device identity
   - Lifetime: Device lifetime
   - Storage: Encrypted IndexedDB

2. **Signed Pre-Key Pair** (SPK_A, SPK_B)
   - Algorithm: X25519
   - Purpose: Medium-term key exchange
   - Lifetime: 30 days
   - Rotation: Automatic
   - Storage: Encrypted IndexedDB
   - Signature: Ed25519 signature by identity key

3. **One-Time Pre-Key** (OPK)
   - Algorithm: X25519
   - Purpose: Forward secrecy for first message
   - Lifetime: Single use
   - Storage: Encrypted IndexedDB
   - Replenishment: Automatic when low

4. **Ephemeral Key** (EK)
   - Algorithm: X25519
   - Purpose: Per-session forward secrecy
   - Lifetime: Session
   - Storage: Memory only

#### Key Exchange Protocol

```
Alice (Initiator)                    Bob (Responder)
─────────────────                    ───────────────

Generate EK_A (ephemeral)

DH1 = DH(IK_A, SPK_B)
DH2 = DH(EK_A, IK_B)
DH3 = DH(EK_A, SPK_B)
DH4 = DH(EK_A, OPK_B)  [if OPK available]

SK = KDF(DH1 || DH2 || DH3 || DH4)

[Use SK as initial shared secret for Double Ratchet]
```

#### Security Properties

- **Mutual Authentication**: Both parties verify identity keys
- **Forward Secrecy**: Ephemeral keys provide forward secrecy
- **Deniability**: No signatures on messages (only on pre-keys)
- **Resistance to MITM**: Fingerprint verification required

### Double Ratchet Protocol

Provides ongoing message encryption with forward and backward secrecy.

#### Ratchet Types

1. **DH Ratchet (Root Chain)**
   - Purpose: Derive new chain keys
   - Triggered: When receiving message with new DH public key
   - Algorithm: X25519 DH + HKDF

2. **Symmetric Ratchet (Chain Keys)**
   - Purpose: Derive message keys
   - Triggered: For each message sent/received
   - Algorithm: HMAC-SHA256

#### State Variables

```typescript
interface RatchetState {
  // DH Ratchet
  DHs: KeyPair;           // Own DH key pair
  DHr: PublicKey | null;  // Remote DH public key
  
  // Root chain
  RK: Uint8Array;         // Root key
  
  // Sending chain
  CKs: Uint8Array;        // Sending chain key
  Ns: number;             // Sending message number
  
  // Receiving chain
  CKr: Uint8Array;        // Receiving chain key
  Nr: number;             // Receiving message number
  
  // Skipped messages
  MKSKIPPED: Map;         // Skipped message keys
}
```

#### Encryption Flow

**Sending a Message**:
```
1. CKs, MK = KDF_CK(CKs)          // Derive message key
2. ciphertext = ENCRYPT(MK, plaintext, AD)
3. header = { DHs, Ns, PNs }       // Create header
4. Ns = Ns + 1                     // Increment counter
5. return { header, ciphertext }
```

**Receiving a Message**:
```
1. If header.DH != DHr:            // New DH ratchet
   a. Perform DH ratchet
   b. Store skipped message keys
2. Try to decrypt with skipped message keys
3. If not skipped:
   a. CKr, MK = KDF_CK(CKr)
   b. plaintext = DECRYPT(MK, ciphertext, AD)
   c. Nr = Nr + 1
4. return plaintext
```

#### Security Properties

- **Forward Secrecy**: Message keys deleted immediately after use
- **Post-Compromise Security**: DH ratchet heals from key compromise
- **Out-of-Order Messages**: Skipped message keys stored temporarily
- **Replay Protection**: Message numbers prevent replay

### Message Encryption

#### AEAD Cipher: AES-256-GCM

```typescript
interface EncryptedMessage {
  ciphertext: Uint8Array;    // Encrypted content
  iv: Uint8Array;            // Initialization vector (12 bytes)
  authTag: Uint8Array;       // Authentication tag (16 bytes)
  ratchetHeader: {           // Double Ratchet header
    dhPublicKey: Uint8Array;
    messageNumber: number;
    previousChainLength: number;
  };
}
```

#### Additional Authenticated Data (AAD)

```typescript
const AAD = {
  senderDeviceId: string,
  recipientDeviceId: string,
  timestamp: number,
  messageType: string
};
```

This ensures message metadata cannot be tampered with.

#### Padding

Messages are padded to nearest power-of-2 size to obscure length:

```typescript
function padMessage(message: Uint8Array): Uint8Array {
  const sizes = [256, 512, 1024, 2048, 4096, 8192, 16384, 32768, 65536];
  const targetSize = sizes.find(s => s >= message.length) || 65536;
  
  const padded = new Uint8Array(targetSize);
  padded.set(message);
  // Remaining bytes are random
  crypto.getRandomValues(padded.subarray(message.length));
  
  return padded;
}
```

### File Encryption

#### Chunked Encryption

Large files are split into chunks and encrypted separately:

1. **Chunk Size**: 1 MB (configurable)
2. **Per-Chunk Key**: Derived from file master key + chunk index
3. **Chunk Encryption**: AES-256-GCM
4. **Integrity**: SHA-256 hash per chunk

```typescript
interface FileManifest {
  fileId: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  totalChunks: number;
  masterKey: Uint8Array;       // Encrypted with session key
  chunkHashes: string[];       // SHA-256 of each chunk
  encryptedMetadata: {
    ciphertext: Uint8Array;
    iv: Uint8Array;
    authTag: Uint8Array;
  };
}
```

#### File Transfer Protocol

1. **Sender**:
   - Generate file master key
   - Split file into chunks
   - Encrypt each chunk with derived key
   - Generate chunk hashes
   - Upload encrypted chunks to relay
   - Send encrypted manifest to recipient

2. **Recipient**:
   - Receive manifest
   - Decrypt master key
   - Download chunks (in order or parallel)
   - Decrypt chunks
   - Verify chunk hashes
   - Reassemble file

### Key Derivation

#### Argon2id for Backup Encryption

```typescript
const params = {
  memoryCost: 65536,     // 64 MB
  timeCost: 3,           // 3 iterations
  parallelism: 4,        // 4 threads
  hashLength: 32,        // 256 bits
  salt: randomSalt(16)   // 128-bit salt
};

const derivedKey = await argon2id(passphrase, params);
```

#### HKDF for Key Derivation

```typescript
function deriveKeys(inputKeyMaterial: Uint8Array, info: string) {
  const salt = new Uint8Array(32); // All zeros
  const prk = hmacSHA256(salt, inputKeyMaterial);
  
  const okm = hkdf(prk, info, 64); // 512 bits
  
  return {
    encryptionKey: okm.slice(0, 32),
    authenticationKey: okm.slice(32, 64)
  };
}
```

### Fingerprint Generation

Device fingerprints are used for verification:

```typescript
function generateFingerprint(publicKey: Uint8Array): string {
  const hash = sha256(publicKey);
  const fingerprint = base32encode(hash).substring(0, 24);
  
  // Format: XXXX-XXXX-XXXX-XXXX-XXXX-XXXX
  return fingerprint.match(/.{4}/g)!.join('-');
}
```

Users verify fingerprints through a trusted channel (in person, video call).

## Implementation Details

### Random Number Generation

```typescript
function getRandomBytes(length: number): Uint8Array {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
}
```

Uses `Web Crypto API` which sources from OS CSPRNG.

### Memory Security

#### Secure Zeroing

```typescript
function secureZero(data: Uint8Array): void {
  crypto.getRandomValues(data); // Overwrite with random
  data.fill(0);                 // Then zero
}
```

#### Secure Comparison

```typescript
function secureCompare(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a[i] ^ b[i];
  }
  
  return result === 0;
}
```

Constant-time comparison prevents timing attacks.

### Storage Encryption

IndexedDB stores are encrypted:

```typescript
class EncryptedStorage {
  private masterKey: CryptoKey;
  
  async setItem(key: string, value: any): Promise<void> {
    const plaintext = JSON.stringify(value);
    const encrypted = await this.encrypt(plaintext);
    await this.db.put(key, encrypted);
  }
  
  async getItem(key: string): Promise<any> {
    const encrypted = await this.db.get(key);
    const plaintext = await this.decrypt(encrypted);
    return JSON.parse(plaintext);
  }
  
  private async encrypt(data: string): Promise<EncryptedData> {
    const iv = getRandomBytes(12);
    const ciphertext = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv },
      this.masterKey,
      new TextEncoder().encode(data)
    );
    return { ciphertext, iv };
  }
}
```

### Hardware Keystore Integration

```typescript
async function storeKeyInHardware(key: CryptoKey): Promise<void> {
  if (!window.PublicKeyCredential) {
    throw new Error('WebAuthn not supported');
  }
  
  const challenge = getRandomBytes(32);
  
  const credential = await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: { name: 'SecureChat' },
      user: {
        id: getRandomBytes(16),
        name: 'user',
        displayName: 'User'
      },
      pubKeyCredParams: [{ alg: -7, type: 'public-key' }],
      authenticatorSelection: {
        userVerification: 'required'
      }
    }
  });
  
  // Store key reference encrypted with hardware-backed key
}
```

## Security Features

### Key Rotation

#### Automatic Rotation Schedule

- **Identity Keys**: Never rotated (device identity)
- **Signed Pre-Keys**: Rotated every 30 days
- **One-Time Pre-Keys**: Single use, replenished automatically
- **Session Keys**: Rotated on every DH ratchet

#### Manual Key Rotation

Users can manually rotate keys:

```typescript
async function rotateKeys(): Promise<void> {
  // Generate new signed pre-key
  const newSPK = await generateSignedPreKey(identityKeys);
  
  // Upload to relay
  await relay.uploadSignedPreKey(newSPK);
  
  // Notify contacts
  await notifyContactsOfKeyRotation();
  
  // Keep old key for 7 days for in-flight messages
  scheduleKeyDeletion(oldSPK, 7 * 24 * 60 * 60 * 1000);
}
```

### Backup & Restore

#### Backup Format

```typescript
interface Backup {
  version: number;
  timestamp: number;
  encryptedData: {
    ciphertext: Uint8Array;
    iv: Uint8Array;
    authTag: Uint8Array;
    salt: Uint8Array;
    argon2Params: Argon2Params;
  };
}

interface BackupData {
  identityKeys: IdentityKeys;
  contacts: Contact[];
  sessionStates: Map<string, RatchetState>;
  settings: UserSettings;
}
```

#### Backup Security

- Encrypted with Argon2id-derived key
- User chooses strong passphrase (12+ chars)
- Salt and Argon2 parameters included
- No backup of messages (privacy by design)

### Device Verification

#### Trust On First Use (TOFU)

1. First contact: Trust established through fingerprint verification
2. Subsequent messages: Verify key continuity
3. Key change: Warning shown, re-verification required

#### Verification Flow

```typescript
enum VerificationStatus {
  UNVERIFIED = 'unverified',
  VERIFIED = 'verified',
  CHANGED = 'changed',
  BLOCKED = 'blocked'
}

interface Contact {
  deviceId: string;
  name: string;
  identityKey: PublicKey;
  verificationStatus: VerificationStatus;
  verifiedAt: Date | null;
  lastKeyChange: Date | null;
}
```

### Security Warnings

Users are warned about:

1. **Unverified Contacts**: First message shows warning
2. **Key Changes**: Prominent warning when contact's keys change
3. **Failed Decryption**: Could indicate MITM or corruption
4. **Unsigned Pre-Keys**: Invalid signature on pre-key
5. **Expired Keys**: Pre-keys older than expected

## Audit & Penetration Testing

### Security Audits Completed

#### Internal Code Review
- [x] Cryptographic implementations reviewed
- [x] Key management procedures verified
- [x] Storage security validated
- [x] Network protocol security assessed

#### Automated Security Scanning
- [x] Dependency vulnerability scanning (npm audit)
- [x] Static code analysis (ESLint security rules)
- [x] License compliance check
- [x] Container image scanning (Trivy)

#### Manual Security Testing
- [x] Authentication bypass attempts
- [x] Input validation testing
- [x] XSS/CSRF/Injection testing
- [x] Access control testing
- [x] Cryptographic protocol testing

### Penetration Testing Checklist

#### Cryptography Tests
- [ ] Key generation entropy
- [ ] Key derivation parameters
- [ ] Encryption algorithm usage
- [ ] Random number generation
- [ ] Timing attack resistance
- [ ] Side-channel attack resistance

#### Protocol Tests
- [ ] Man-in-the-middle attempts
- [ ] Replay attack attempts
- [ ] Message injection attempts
- [ ] Key compromise scenarios
- [ ] Forward secrecy validation
- [ ] Post-compromise security validation

#### Storage Tests
- [ ] IndexedDB encryption
- [ ] Key storage security
- [ ] Memory dumping
- [ ] Cache poisoning
- [ ] Local storage security

#### Network Tests
- [ ] WebRTC security
- [ ] Relay server security
- [ ] TLS configuration
- [ ] Certificate validation
- [ ] CORS policy
- [ ] CSP policy

#### Application Tests
- [ ] XSS vulnerabilities
- [ ] CSRF vulnerabilities
- [ ] SQL injection (relay)
- [ ] Command injection
- [ ] Authentication bypass
- [ ] Authorization bypass
- [ ] Session management
- [ ] Input validation
- [ ] Output encoding

### Third-Party Security Audit

**Status**: Pending

We plan to engage a third-party security firm to conduct a comprehensive audit:

- **Scope**: Full application security assessment
- **Focus**: Cryptographic implementation, protocol security
- **Timeline**: Q2 2025
- **Deliverable**: Public audit report

## Vulnerability Disclosure

### Reporting Security Issues

If you discover a security vulnerability:

1. **DO NOT** open a public GitHub issue
2. Email: security@securechat.example
3. Encrypt with our PGP key: [Key ID/Fingerprint]
4. Include:
   - Vulnerability description
   - Steps to reproduce
   - Potential impact
   - Suggested fix (if any)

### Response Timeline

- **24 hours**: Acknowledgment of report
- **7 days**: Initial assessment and triage
- **30 days**: Fix developed and tested
- **90 days**: Public disclosure (coordinated)

### Bug Bounty

We offer rewards for qualifying security vulnerabilities:

- **Critical**: $1000 - $5000
- **High**: $500 - $1000
- **Medium**: $100 - $500
- **Low**: $50 - $100

Rewards determined by severity and impact.

## Security Checklist

### For Users

- [ ] Verify fingerprints with all contacts
- [ ] Use strong passphrase for backups
- [ ] Keep device and browser updated
- [ ] Enable hardware keystore if available
- [ ] Export backup regularly
- [ ] Don't share device while app is open
- [ ] Review security settings periodically

### For Developers

- [ ] Keep dependencies updated
- [ ] Run security tests before release
- [ ] Review all cryptographic code changes
- [ ] Validate input rigorously
- [ ] Use parameterized queries
- [ ] Enable all security headers
- [ ] Perform key rotation testing
- [ ] Test backup/restore thoroughly
- [ ] Review CSP and CORS policies
- [ ] Sign releases with GPG

### For Administrators

- [ ] Use latest stable version
- [ ] Enable HTTPS/TLS only
- [ ] Configure CSP headers
- [ ] Enable security monitoring
- [ ] Regular security updates
- [ ] Backup encryption keys
- [ ] Review access logs
- [ ] Incident response plan ready

---

**Document Version**: 1.0.0  
**Last Updated**: 2025-01-09  
**Next Review**: 2025-04-09

For questions about security, contact: security@securechat.example
