# SecureChat P2P E2EE - User Manual

## Table of Contents
1. [Introduction](#introduction)
2. [Getting Started](#getting-started)
3. [Key Features](#key-features)
4. [Using SecureChat](#using-securechat)
5. [Security & Privacy](#security--privacy)
6. [Troubleshooting](#troubleshooting)
7. [FAQ](#faq)

## Introduction

SecureChat is a peer-to-peer, end-to-end encrypted messaging application that prioritizes your privacy and security. All your messages, files, and media are encrypted on your device before being sent, ensuring only you and your intended recipient can read them.

### Why SecureChat?

- **End-to-End Encryption**: Military-grade encryption using X3DH and Double Ratchet protocols
- **Peer-to-Peer**: Direct device-to-device communication without centralized servers
- **Privacy First**: No phone numbers, emails, or personal information required
- **Offline Messaging**: Store-and-forward relay for offline message delivery
- **Secure File Sharing**: Encrypted file transfers with resumable uploads

## Getting Started

### Initial Setup

1. **Open SecureChat** in your web browser
2. **Create Your Identity**:
   - Click "Create Identity" on the welcome screen
   - Your cryptographic keys are generated locally on your device
   - A unique device fingerprint is created for verification

3. **Save Your Backup**:
   - Go to Settings → Security → Backup & Restore
   - Export your encrypted backup with a strong passphrase
   - Store this backup safely - you'll need it to restore your identity

### Pairing with Contacts

To start chatting with someone, you need to pair your devices:

1. **Method 1: QR Code Pairing**
   - Click the "Add Contact" button
   - Have your contact open SecureChat and click "Pair Device"
   - Scan their QR code with your device
   - Verify the security fingerprint matches

2. **Method 2: Manual Pairing**
   - Share your device ID with your contact
   - They enter your device ID in their "Add Contact" form
   - Both devices will show a security fingerprint
   - Verify the fingerprints match via a secure channel (in person, video call)

### Verification

**Important**: Always verify the security fingerprint with your contact through a separate, trusted channel. This prevents man-in-the-middle attacks.

The fingerprint is shown as:
- 6 groups of 4 characters (e.g., `A1B2 C3D4 E5F6 G7H8 I9J0 K1L2`)
- Visual blocks for easy comparison

## Key Features

### Messaging

#### Text Messages
- Send encrypted text messages instantly
- Support for emojis and Unicode characters
- Message status indicators:
  - ⏱️ Pending: Message is being sent
  - ✓ Sent: Message left your device
  - ✓✓ Delivered: Message reached recipient
  - ✓✓ Read: Recipient opened the message

#### Rich Features
- **Reply**: Long-press or right-click a message to reply
- **Reactions**: Add emoji reactions to messages
- **Forward**: Share messages with other contacts
- **Delete**: Remove messages locally or for everyone
- **Copy**: Copy message text to clipboard
- **Search**: Find messages using Ctrl/Cmd + K

#### Typing Indicators
See when your contact is typing a message.

### File Sharing

#### Supported File Types
- **Images**: JPEG, PNG, WebP, GIF
- **Videos**: MP4, WebM, MOV
- **Audio**: MP3, AAC, OGG, WAV
- **Documents**: PDF, TXT, DOC, XLSX, and more

#### Sending Files
1. Click the paperclip icon in the message composer
2. Select file(s) from your device
3. Files are automatically chunked, encrypted, and sent
4. View upload progress in real-time

#### Large File Support
- Files up to 2GB supported
- Automatic chunking for reliable transfers
- Pause and resume functionality
- Automatic retry on network interruption

#### Receiving Files
- Thumbnails shown inline for images
- Click to view full size in lightbox
- Download button to save to device
- Automatic verification of file integrity

### Media Viewing

#### Image Gallery
- Swipe through images in lightbox
- Pinch to zoom
- Keyboard navigation (←/→ arrows)

#### Video & Audio Playback
- In-line media player
- Playback controls
- Seek through media

### Privacy Features

#### User Status
- Set your status: Online, Away, Busy, Offline
- Custom status messages
- Last seen timestamps (configurable)

#### Privacy Settings
- **Message Padding**: Obscures message lengths to prevent traffic analysis
- **Batching**: Groups messages to hide communication patterns
- **Read Receipts**: Control who sees when you read messages
- **Typing Indicators**: Control who sees when you're typing
- **Last Seen**: Control who sees your last activity time

### Security Features

#### Key Management
- Automatic key rotation
- Hardware keystore integration (when available)
- Secure key derivation using Argon2

#### Backup & Restore
1. **Creating Backups**:
   - Settings → Security → Backup & Restore
   - Click "Export Backup"
   - Choose a strong passphrase (12+ characters recommended)
   - Download the encrypted backup file

2. **Restoring from Backup**:
   - Settings → Security → Backup & Restore
   - Click "Import Backup"
   - Select your backup file
   - Enter your passphrase
   - Your identity and contacts will be restored

#### Device Verification
- Verify new devices before accepting messages
- Re-verify if a contact's keys change
- Security warnings for unverified contacts

### Accessibility

SecureChat is designed to be accessible to all users:

#### Keyboard Navigation
- `Enter`: Send message
- `Shift + Enter`: New line in message
- `Ctrl/Cmd + K`: Open search
- `←/→`: Navigate media lightbox
- `Esc`: Close dialogs and lightbox
- `Tab`: Navigate between elements

#### Screen Reader Support
- ARIA labels on all interactive elements
- Semantic HTML structure
- Status announcements for important events

#### Visual Accessibility
- **High Contrast Mode**: Enhanced contrast for better visibility
- **Font Size Scaling**: Adjust text size to your preference
- **Reduced Motion**: Disable animations if they cause discomfort

Access these settings in Settings → Accessibility.

## Using SecureChat

### Starting a Conversation

1. Click on a contact in the sidebar
2. Type your message in the composer at the bottom
3. Press Enter or click Send
4. Your message is encrypted and sent immediately

### Managing Contacts

#### View Contact Info
- Click the contact's avatar or name in the chat header
- View security fingerprint, verification status, last seen

#### Block/Unblock Contacts
- Open contact profile
- Click "Block Contact" to stop receiving messages
- Click "Unblock Contact" to resume communication

#### Pin Important Contacts
- Right-click on a contact in the sidebar
- Select "Pin to Top"
- Pinned contacts appear at the top of your list

### Offline Messaging

If your contact is offline, messages are stored on the relay:

1. Your message is encrypted and sent to the relay
2. The relay stores it temporarily (up to 7 days)
3. When your contact comes online, they receive the message
4. Status indicator shows when message is delivered

### Connection Status

The app shows your connection status:
- **Connected**: Direct P2P connection active
- **Relay**: Connected through relay server
- **Offline**: No connection available
- **Reconnecting**: Attempting to restore connection

## Security & Privacy

### How Encryption Works

SecureChat uses industry-standard cryptographic protocols:

1. **X3DH (Extended Triple Diffie-Hellman)**: For initial key exchange
2. **Double Ratchet**: For ongoing message encryption with forward secrecy
3. **AES-256-GCM**: For symmetric encryption
4. **Ed25519/X25519**: For signatures and key exchange

### What We Don't Know

SecureChat is designed so that:
- We can't read your messages
- We don't know who you're talking to
- We don't know when you're talking
- We don't store your messages permanently
- We don't require personal information

### What We Do Store (Temporarily)

- Encrypted messages on the relay (max 7 days)
- Connection metadata (for routing only)
- No message content or metadata is stored permanently

### Best Practices

1. **Verify Fingerprints**: Always verify security fingerprints with new contacts
2. **Strong Passphrases**: Use 12+ character passphrases for backups
3. **Regular Backups**: Export backups regularly and store them safely
4. **Software Updates**: Keep SecureChat updated for latest security patches
5. **Device Security**: Use a strong device password and keep your OS updated
6. **Secure Channels**: Verify fingerprints through trusted channels (in person, video call)

## Troubleshooting

### Can't Connect to Contact

1. **Check Internet Connection**: Ensure both devices have internet access
2. **Firewall/Router**: Make sure WebRTC connections aren't blocked
3. **Relay Connection**: Verify relay server is accessible
4. **Re-pair**: Try removing and re-adding the contact

### Messages Not Delivering

1. **Check Connection Status**: Look at status indicator in chat header
2. **Contact Online Status**: Contact may be offline (message will deliver when they reconnect)
3. **Storage Full**: Check if relay storage is full (rare)
4. **Re-send**: Try sending the message again

### File Transfer Failed

1. **File Size**: Ensure file is under 2GB
2. **Storage Space**: Check available storage on both devices
3. **Connection Stability**: File transfers require stable connection
4. **Resume**: Try resuming the transfer if it was interrupted

### Can't Restore Backup

1. **Correct Passphrase**: Double-check your passphrase (case-sensitive)
2. **File Integrity**: Ensure backup file isn't corrupted
3. **Compatible Version**: Backup must be from same or earlier version
4. **Clear Storage**: Try clearing app data before restoring

### Performance Issues

1. **Clear Cache**: Settings → Storage → Clear Cache
2. **Message History**: Archive or delete old conversations
3. **Browser**: Try a different browser or update your current one
4. **Device Resources**: Close other tabs/apps using resources

## FAQ

### Is SecureChat truly private?

Yes. All messages are end-to-end encrypted using military-grade cryptography. Only you and your intended recipient can decrypt messages.

### Do I need to create an account?

No. SecureChat doesn't require any personal information, phone numbers, or email addresses.

### What happens if I lose my device?

Your encrypted backup allows you to restore your identity on a new device. Without the backup and passphrase, your data cannot be recovered.

### Can SecureChat see my messages?

No. Messages are encrypted on your device before transmission. We cannot decrypt or read your messages.

### Is there a message size limit?

Text messages are limited to ~64KB. Files can be up to 2GB.

### How long are messages stored on the relay?

Messages on the relay are automatically deleted after 7 days or when delivered, whichever comes first.

### Can I use SecureChat on multiple devices?

Each device has its own identity. You'll need to pair each device separately with your contacts.

### Is SecureChat open source?

Yes. You can review the code at [repository URL].

### How do I report a security issue?

Email security@securechat.example with details. We have a responsible disclosure policy and will respond promptly.

### Does SecureChat work offline?

You need internet to send/receive messages, but you can compose messages offline and they'll send when reconnected.

---

For additional help, visit our documentation at docs.securechat.example or join our community forum.

**Version**: 1.0.0  
**Last Updated**: 2025-01-09
