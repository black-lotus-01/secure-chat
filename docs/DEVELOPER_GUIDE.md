# SecureChat P2P E2EE - Developer Guide

## Table of Contents
1. [Architecture Overview](#architecture-overview)
2. [Getting Started](#getting-started)
3. [Project Structure](#project-structure)
4. [Core Components](#core-components)
5. [Cryptography](#cryptography)
6. [Networking](#networking)
7. [Storage](#storage)
8. [Testing](#testing)
9. [Contributing](#contributing)
10. [API Reference](#api-reference)

## Architecture Overview

SecureChat is built using a modular, layered architecture:

```
┌─────────────────────────────────────┐
│         React UI Layer              │
├─────────────────────────────────────┤
│      Components & Hooks             │
├─────────────────────────────────────┤
│    Business Logic Layer             │
│  (Messaging, Contacts, Files)       │
├─────────────────────────────────────┤
│      Cryptography Layer             │
│  (Encryption, Keys, Identity)       │
├─────────────────────────────────────┤
│       Storage Layer                 │
│  (IndexedDB, Encrypted Storage)     │
├─────────────────────────────────────┤
│      Network Layer                  │
│  (WebRTC P2P, Relay Client)         │
└─────────────────────────────────────┘
```

### Technology Stack

- **Frontend**: React 18, TypeScript, Vite
- **UI**: Tailwind CSS, shadcn/ui, Radix UI
- **Cryptography**: @noble/curves, @noble/hashes, @noble/ciphers
- **Storage**: IndexedDB, Encrypted Storage
- **Networking**: WebRTC, Supabase (relay)
- **Testing**: Vitest, Testing Library
- **Build**: Docker, CI/CD (GitHub Actions)

### Key Design Principles

1. **Security First**: All crypto operations happen client-side
2. **Privacy by Design**: Minimal metadata, no tracking
3. **Offline First**: Core functionality works without constant connectivity
4. **Progressive Enhancement**: Works on all modern browsers
5. **Accessibility**: WCAG 2.1 AA compliant

## Getting Started

### Prerequisites

- Node.js 18+ or 20+
- npm or bun
- Git

### Installation

```bash
# Clone the repository
git clone https://github.com/yourusername/securechat.git
cd securechat

# Install dependencies
npm install

# Start development server
npm run dev
```

### Environment Setup

No environment variables needed for local development. The app uses hardcoded Supabase project URLs.

### Development Server

```bash
npm run dev
```

Access the app at `http://localhost:8080`

### Building

```bash
# Production build
npm run build

# Preview production build
npm run preview
```

## Project Structure

```
securechat/
├── src/
│   ├── components/          # React components
│   │   ├── accessibility/   # Accessibility components
│   │   ├── auth/           # Authentication components
│   │   ├── chat/           # Chat UI components
│   │   ├── files/          # File transfer components
│   │   ├── identity/       # Identity & pairing components
│   │   ├── media/          # Media viewing components
│   │   ├── messaging/      # Messaging components
│   │   ├── notifications/  # Notification components
│   │   ├── p2p/            # P2P connection components
│   │   ├── security/       # Security settings components
│   │   └── ui/             # Reusable UI components (shadcn)
│   ├── hooks/              # Custom React hooks
│   ├── lib/                # Core libraries
│   │   ├── crypto/         # Cryptography implementations
│   │   ├── files/          # File handling
│   │   ├── identity/       # Identity management
│   │   ├── messaging/      # Message protocols
│   │   ├── p2p/            # P2P networking
│   │   ├── relay/          # Relay client
│   │   ├── security/       # Security utilities
│   │   ├── storage/        # Storage layer
│   │   └── utils/          # Utility functions
│   ├── pages/              # Page components
│   ├── integrations/       # External integrations
│   │   └── supabase/       # Supabase client
│   └── test/               # Test setup
├── supabase/
│   ├── functions/          # Edge functions
│   │   ├── blob-storage/   # File blob storage
│   │   └── relay-api/      # Message relay
│   └── migrations/         # Database migrations
├── docs/                   # Documentation
├── .github/
│   └── workflows/          # CI/CD pipelines
├── public/                 # Static assets
└── [config files]
```

## Core Components

### Cryptography Module (`src/lib/crypto/`)

#### Key Management (`keys.ts`)

```typescript
import { generateIdentityKeys, generateSignedPreKey } from '@/lib/crypto/keys';

// Generate identity keys
const identity = await generateIdentityKeys();
// Returns: { identityKeyPair, registrationId }

// Generate signed pre-key
const signedPreKey = await generateSignedPreKey(identity.identityKeyPair);
```

#### Encryption (`encryption.ts`)

```typescript
import { encryptMessage, decryptMessage } from '@/lib/crypto/encryption';

// Encrypt
const encrypted = await encryptMessage(plaintext, key);
// Returns: { ciphertext, iv, authTag }

// Decrypt
const decrypted = await decryptMessage(encrypted, key);
```

#### Double Ratchet (`messaging/double-ratchet.ts`)

Implements Signal Protocol's Double Ratchet algorithm:

```typescript
import { DoubleRatchet } from '@/lib/messaging/double-ratchet';

// Initialize
const ratchet = new DoubleRatchet(sharedSecret, role);

// Encrypt message
const encrypted = await ratchet.encrypt(plaintext);

// Decrypt message
const decrypted = await ratchet.decrypt(encrypted);
```

### Storage Module (`src/lib/storage/`)

#### Encrypted Storage (`encrypted-storage.ts`)

```typescript
import { EncryptedStorage } from '@/lib/storage/encrypted-storage';

const storage = new EncryptedStorage('myStore');

// Store data
await storage.setItem('key', data);

// Retrieve data
const data = await storage.getItem('key');

// Remove data
await storage.removeItem('key');
```

### Networking Module (`src/lib/p2p/`)

#### WebRTC Connection (`webrtc.ts`)

```typescript
import { WebRTCConnection } from '@/lib/p2p/webrtc';

// Create connection
const connection = new WebRTCConnection(config);

// Set up event handlers
connection.on('connected', () => console.log('Connected'));
connection.on('data', (data) => handleMessage(data));
connection.on('disconnected', () => console.log('Disconnected'));

// Send data
await connection.send(data);

// Close connection
await connection.close();
```

#### Device Discovery (`device-discovery.ts`)

```typescript
import { DeviceDiscovery } from '@/lib/p2p/device-discovery';

const discovery = new DeviceDiscovery();

// Start discovery
discovery.start((device) => {
  console.log('Found device:', device);
});

// Stop discovery
discovery.stop();
```

### Relay Client (`src/lib/relay/`)

```typescript
import { RelayClient } from '@/lib/relay/relay-client';

const relay = new RelayClient(supabase, deviceId);

// Send message
await relay.sendMessage(recipientId, encryptedMessage);

// Poll for messages
const messages = await relay.pollMessages();

// Mark message as delivered
await relay.markDelivered(messageId);
```

## Cryptography

### Protocols Implemented

#### X3DH (Extended Triple Diffie-Hellman)

Used for initial key exchange between devices:

1. **Identity Keys**: Long-term Ed25519 keys for device identity
2. **Signed Pre-Key**: Medium-term X25519 key signed by identity key
3. **One-Time Pre-Keys**: Single-use X25519 keys for forward secrecy
4. **Ephemeral Keys**: Per-session X25519 keys

Implementation in `src/lib/messaging/double-ratchet.ts`

#### Double Ratchet

Provides forward secrecy and post-compromise security:

1. **Root Chain**: DH ratchet for deriving chain keys
2. **Sending Chain**: Derives message keys for sending
3. **Receiving Chain**: Derives message keys for receiving
4. **Message Keys**: One-time keys for each message

Implementation in `src/lib/messaging/double-ratchet.ts`

#### Encryption Algorithms

- **AES-256-GCM**: Symmetric encryption (messages, files)
- **Argon2id**: Key derivation (backups, passphrases)
- **SHA-256**: Hashing (fingerprints, checksums)
- **Ed25519**: Signatures (identity verification)
- **X25519**: Key exchange (DH operations)

### Key Storage

Keys are stored encrypted in IndexedDB:

```typescript
// Store keys
await keyStorage.storeIdentityKeys(identityKeys);
await keyStorage.storePreKeys(preKeys);
await keyStorage.storeSessionKeys(contactId, sessionKeys);

// Retrieve keys
const identityKeys = await keyStorage.getIdentityKeys();
const sessionKeys = await keyStorage.getSessionKeys(contactId);
```

### Backup & Restore

```typescript
import { exportBackup, importBackup } from '@/lib/crypto/backup-restore';

// Export
const backup = await exportBackup(passphrase);
// Returns encrypted JSON string

// Import
await importBackup(backup, passphrase);
// Restores all keys and data
```

## Networking

### WebRTC P2P Connections

#### Connection Flow

1. **Discovery**: Find devices on local network (mDNS/UDP)
2. **Signaling**: Exchange SDP offers via relay
3. **ICE**: Gather and exchange ICE candidates
4. **Connection**: Establish P2P datachannel
5. **Verification**: Verify connection security

#### Configuration

```typescript
const rtcConfig = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ],
  iceTransportPolicy: 'all',
  bundlePolicy: 'max-bundle',
  rtcpMuxPolicy: 'require'
};
```

### Relay Server

Store-and-forward relay for offline message delivery:

#### Sending Messages

```typescript
POST /relay-api/messages
{
  "recipientDeviceId": "abc123",
  "encryptedContent": "...",
  "contentType": "text/plain",
  "priority": 5,
  "ttl": 604800 // 7 days
}
```

#### Polling Messages

```typescript
GET /relay-api/messages?deviceId=abc123
```

#### Blob Storage

```typescript
POST /blob-storage
Binary file data

Returns: { blobHash, url, expiresAt }
```

## Storage

### IndexedDB Structure

```typescript
// Stores
databases = {
  identity: {
    keyPath: 'id',
    indexes: ['deviceId', 'createdAt']
  },
  contacts: {
    keyPath: 'deviceId',
    indexes: ['name', 'verified', 'createdAt']
  },
  messages: {
    keyPath: 'id',
    indexes: ['contactId', 'timestamp', 'status']
  },
  keys: {
    keyPath: 'id',
    indexes: ['type', 'contactId']
  },
  files: {
    keyPath: 'id',
    indexes: ['messageId', 'status', 'timestamp']
  }
};
```

### Encryption

All sensitive data in IndexedDB is encrypted using AES-256-GCM with a master key derived from a random salt.

## Testing

### Running Tests

```bash
# Run all tests
npm test

# Run with coverage
npm run test:coverage

# Run specific test file
npm test src/lib/crypto/__tests__/encryption.test.ts

# Watch mode
npm test -- --watch
```

### Test Structure

```typescript
import { describe, it, expect, beforeEach, afterEach } from 'vitest';

describe('Component/Module Name', () => {
  beforeEach(() => {
    // Setup
  });

  afterEach(() => {
    // Cleanup
  });

  it('should do something', async () => {
    // Arrange
    const input = 'test';

    // Act
    const result = await functionUnderTest(input);

    // Assert
    expect(result).toBe('expected');
  });
});
```

### Writing Tests

#### Unit Tests

Test individual functions and modules in isolation:

```typescript
// src/lib/crypto/__tests__/encryption.test.ts
describe('Encryption', () => {
  it('should encrypt and decrypt correctly', async () => {
    const plaintext = 'secret message';
    const key = await generateKey();
    
    const encrypted = await encryptMessage(plaintext, key);
    const decrypted = await decryptMessage(encrypted, key);
    
    expect(decrypted).toBe(plaintext);
  });
});
```

#### Integration Tests

Test interactions between modules:

```typescript
// src/__tests__/integration/messaging.test.ts
describe('Messaging Integration', () => {
  it('should send and receive encrypted message', async () => {
    const sender = await createTestDevice();
    const receiver = await createTestDevice();
    
    await pairDevices(sender, receiver);
    
    const message = 'Hello!';
    await sender.sendMessage(receiver.id, message);
    
    const received = await receiver.receiveMessages();
    expect(received[0].content).toBe(message);
  });
});
```

#### E2E Tests

Test complete user flows:

```typescript
// src/__tests__/e2e/pairing.test.ts
describe('Device Pairing E2E', () => {
  it('should pair two devices and exchange messages', async () => {
    const device1 = await setupDevice();
    const device2 = await setupDevice();
    
    const qrCode = await device1.generatePairingCode();
    await device2.scanPairingCode(qrCode);
    
    await device1.verifyFingerprint(device2.fingerprint);
    await device2.verifyFingerprint(device1.fingerprint);
    
    expect(device1.contacts).toContain(device2.id);
    expect(device2.contacts).toContain(device1.id);
  });
});
```

### Manual Testing

See `MANUAL_TESTING.md` for comprehensive manual test scenarios.

## Contributing

### Code Style

- TypeScript strict mode enabled
- ESLint configuration in `eslint.config.js`
- Prettier for formatting
- 2 spaces for indentation

### Git Workflow

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Make changes and commit: `git commit -am 'Add my feature'`
4. Push to branch: `git push origin feature/my-feature`
5. Create Pull Request

### Commit Messages

Follow conventional commits:

```
feat: Add message reactions
fix: Resolve connection timeout issue
docs: Update API documentation
test: Add encryption unit tests
refactor: Simplify key derivation
style: Format code with prettier
chore: Update dependencies
```

### Pull Request Checklist

- [ ] Tests pass (`npm test`)
- [ ] Linting passes (`npm run lint`)
- [ ] TypeScript compiles (`npm run type-check`)
- [ ] Documentation updated
- [ ] Changelog updated
- [ ] Security implications considered
- [ ] Backward compatibility maintained

## API Reference

### Hooks

#### `useContactManagement()`

```typescript
const {
  contacts,
  addContact,
  removeContact,
  updateContact,
  blockContact,
  unblockContact
} = useContactManagement();
```

#### `useMessageActions()`

```typescript
const {
  sendMessage,
  deleteMessage,
  forwardMessage,
  reactToMessage,
  replyToMessage
} = useMessageActions(contactId);
```

#### `useMediaManager()`

```typescript
const {
  uploadFile,
  downloadFile,
  pauseTransfer,
  resumeTransfer,
  cancelTransfer
} = useMediaManager();
```

#### `useNotifications()`

```typescript
const {
  notify,
  requestPermission,
  playSound,
  vibrate
} = useNotifications();
```

### Utilities

#### `src/lib/utils.ts`

```typescript
import { cn, formatBytes, formatDate } from '@/lib/utils';

// Combine class names
const className = cn('base-class', conditionalClass && 'conditional');

// Format file size
formatBytes(1024); // "1 KB"

// Format date
formatDate(new Date()); // "Jan 9, 2025"
```

### Constants

```typescript
// Message types
export const MESSAGE_TYPES = {
  TEXT: 'text',
  FILE: 'file',
  IMAGE: 'image',
  VIDEO: 'video',
  AUDIO: 'audio'
} as const;

// File size limits
export const MAX_FILE_SIZE = 2 * 1024 * 1024 * 1024; // 2GB
export const CHUNK_SIZE = 1024 * 1024; // 1MB

// Timeouts
export const CONNECTION_TIMEOUT = 30000; // 30s
export const MESSAGE_TIMEOUT = 60000; // 60s
```

## Security Considerations

### Input Validation

Always validate and sanitize user input:

```typescript
import { z } from 'zod';

const messageSchema = z.object({
  content: z.string().max(65536),
  type: z.enum(['text', 'file', 'image', 'video', 'audio'])
});

const validated = messageSchema.parse(input);
```

### XSS Prevention

- Never use `dangerouslySetInnerHTML`
- Sanitize user content before rendering
- Use Content Security Policy

### CSRF Protection

- No cookies used (localStorage only)
- CORS properly configured
- Origin validation on WebRTC

### Dependency Security

```bash
# Audit dependencies
npm audit

# Fix vulnerabilities
npm audit fix
```

## Performance Optimization

### Virtual Scrolling

Large message lists use virtual scrolling:

```typescript
import { useVirtualizer } from '@tanstack/react-virtual';

const virtualizer = useVirtualizer({
  count: messages.length,
  getScrollElement: () => parentRef.current,
  estimateSize: () => 60
});
```

### Code Splitting

Routes are lazy-loaded:

```typescript
const ChatPage = lazy(() => import('@/pages/Chat'));
```

### Memoization

Expensive computations are memoized:

```typescript
const memoizedValue = useMemo(() => {
  return expensiveComputation(data);
}, [data]);
```

## Deployment

### Docker

```bash
# Build image
docker build -t securechat:latest .

# Run container
docker run -p 8080:8080 securechat:latest
```

### Docker Compose

```bash
docker-compose up -d
```

### Production Build

```bash
npm run build
```

Outputs to `dist/` directory.

---

For questions or support, open an issue on GitHub or contact the maintainers.

**Version**: 1.0.0  
**Last Updated**: 2025-01-09
