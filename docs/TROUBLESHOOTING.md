# SecureChat P2P E2EE - Troubleshooting Guide

## Table of Contents
1. [Quick Diagnostics](#quick-diagnostics)
2. [Connection Issues](#connection-issues)
3. [Messaging Problems](#messaging-problems)
4. [File Transfer Issues](#file-transfer-issues)
5. [Encryption Errors](#encryption-errors)
6. [Performance Issues](#performance-issues)
7. [Browser Compatibility](#browser-compatibility)
8. [Common Error Messages](#common-error-messages)

## Quick Diagnostics

### Health Check Commands

```bash
# Check application is running
curl http://localhost:8080/health

# Check Supabase connectivity
curl -H "apikey: YOUR_ANON_KEY" \
  https://ifdldioalyajfkajjuzq.supabase.co/rest/v1/

# Check browser console
# Open Developer Tools → Console tab
# Look for errors in red

# Check network requests
# Open Developer Tools → Network tab
# Filter by "Fetch/XHR"
# Look for failed requests (red)

# Check IndexedDB
# Open Developer Tools → Application tab
# Navigate to IndexedDB
# Verify databases exist
```

### System Information

Collect this information when reporting issues:

```javascript
// Run in browser console
console.log({
  userAgent: navigator.userAgent,
  platform: navigator.platform,
  language: navigator.language,
  cookiesEnabled: navigator.cookieEnabled,
  onLine: navigator.onLine,
  webrtc: !!RTCPeerConnection,
  indexedDB: !!window.indexedDB,
  crypto: !!window.crypto.subtle,
  serviceWorker: 'serviceWorker' in navigator
});
```

## Connection Issues

### Issue: Cannot Connect to Relay Server

**Symptoms**:
- "Connection failed" message
- Messages stuck in "pending" state
- Red connection indicator

**Diagnostics**:
```bash
# Test relay connectivity
curl https://ifdldioalyajfkajjuzq.supabase.co

# Check DNS resolution
nslookup ifdldioalyajfkajjuzq.supabase.co

# Test with authentication
curl -H "apikey: YOUR_ANON_KEY" \
  https://ifdldioalyajfkajjuzq.supabase.co/rest/v1/relay_messages?select=count
```

**Solutions**:

1. **Check Internet Connection**:
   ```javascript
   // In browser console
   navigator.onLine // Should be true
   ```

2. **Clear Browser Cache**:
   - Chrome: Settings → Privacy → Clear browsing data
   - Firefox: Settings → Privacy → Clear Data
   - Safari: Develop → Empty Caches

3. **Disable VPN/Proxy**:
   - Temporarily disable VPN
   - Bypass corporate proxy
   - Try different network

4. **Firewall/Antivirus**:
   - Allow connections to `*.supabase.co`
   - Allow WebSocket connections
   - Allow ports 80, 443

5. **Browser Extensions**:
   - Disable ad blockers
   - Disable privacy extensions
   - Try incognito mode

### Issue: P2P Connection Fails

**Symptoms**:
- "Direct connection failed, using relay"
- High latency
- Messages slow to deliver

**Diagnostics**:
```javascript
// Check WebRTC support
console.log({
  RTCPeerConnection: !!window.RTCPeerConnection,
  getUserMedia: !!navigator.mediaDevices?.getUserMedia
});

// Check STUN server
const pc = new RTCPeerConnection({
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
});
pc.createDataChannel('test');
pc.createOffer().then(offer => pc.setLocalDescription(offer));

pc.onicecandidate = (event) => {
  if (event.candidate) {
    console.log('ICE candidate:', event.candidate.candidate);
  }
};
```

**Solutions**:

1. **NAT Traversal**:
   - Both devices need internet access
   - Router must support UPnP or have ports forwarded
   - Consider using TURN server for strict NATs

2. **Network Configuration**:
   - Check router/firewall settings
   - Enable UPnP in router
   - Forward UDP ports 3478-3479 (if possible)

3. **Corporate Networks**:
   - Corporate firewalls may block WebRTC
   - Use VPN to bypass restrictions
   - Contact IT department

### Issue: Reconnection Loops

**Symptoms**:
- Constantly reconnecting
- "Reconnecting..." message persists
- Unstable connection

**Diagnostics**:
```javascript
// Monitor connection state
window.addEventListener('online', () => console.log('Online'));
window.addEventListener('offline', () => console.log('Offline'));

// Check WebSocket state
// Open Developer Tools → Network → WS tab
```

**Solutions**:

1. **Clear Application State**:
   ```javascript
   // In browser console
   localStorage.clear();
   indexedDB.databases().then(dbs => {
     dbs.forEach(db => indexedDB.deleteDatabase(db.name));
   });
   // Then reload page
   ```

2. **Check Network Stability**:
   - Run ping test: `ping 8.8.8.8`
   - Check packet loss
   - Try different network

3. **Increase Timeout Settings**:
   - Settings → Advanced → Connection Timeout
   - Increase to 60 seconds

## Messaging Problems

### Issue: Messages Not Sending

**Symptoms**:
- Message stuck with clock icon (⏱️)
- "Failed to send" error
- Message doesn't appear in chat

**Diagnostics**:
```javascript
// Check message queue
// Open Developer Tools → Application → IndexedDB → messages
// Look for messages with status: 'pending'

// Check encryption
console.log(localStorage.getItem('identity_keys') !== null);
```

**Solutions**:

1. **Verify Identity Setup**:
   - Settings → Security → Identity
   - Ensure keys are generated
   - Regenerate if necessary

2. **Check Contact Verification**:
   - Open contact profile
   - Verify fingerprint matches
   - Re-pair if needed

3. **Retry Sending**:
   - Click on failed message
   - Select "Retry"
   - Or delete and re-send

4. **Clear Message Queue**:
   ```javascript
   // In browser console (CAUTION: deletes pending messages)
   const request = indexedDB.open('SecureChatDB');
   request.onsuccess = (event) => {
     const db = event.target.result;
     const transaction = db.transaction(['messages'], 'readwrite');
     const store = transaction.objectStore('messages');
     const index = store.index('status');
     const query = index.openCursor(IDBKeyRange.only('pending'));
     
     query.onsuccess = (event) => {
       const cursor = event.target.result;
       if (cursor) {
         cursor.delete();
         cursor.continue();
       }
     };
   };
   ```

### Issue: Messages Not Receiving

**Symptoms**:
- Contact's messages don't appear
- No notification sound
- Last message is old

**Diagnostics**:
```javascript
// Check last poll time
console.log(localStorage.getItem('last_poll_time'));

// Manually poll relay
// (This would be done internally by the app)
```

**Solutions**:

1. **Refresh Connection**:
   - Close and reopen chat
   - Or refresh browser

2. **Check Relay Queue**:
   - Messages stored up to 7 days
   - Older messages are deleted
   - Contact may need to resend

3. **Verify Keys**:
   - Settings → Security → Session Keys
   - Verify session with contact exists
   - Re-pair if necessary

### Issue: Can't Decrypt Messages

**Symptoms**:
- "Failed to decrypt message" error
- Messages show as encrypted gibberish
- Red lock icon on message

**Diagnostics**:
```javascript
// Check ratchet state
// Open Developer Tools → Application → IndexedDB → session_states
// Verify entry exists for contact
```

**Solutions**:

1. **Session Out of Sync**:
   - Ask contact to send a new message
   - Double Ratchet will re-sync
   - Or re-pair with contact

2. **Corrupted Keys**:
   - Settings → Security → Reset Session with [Contact]
   - This will require re-pairing

3. **Restore from Backup**:
   - If you restored from backup, session may be out of sync
   - Re-pair with all contacts
   - Future messages will work

## File Transfer Issues

### Issue: File Upload Fails

**Symptoms**:
- Upload progress stuck
- "Upload failed" error
- File doesn't appear in chat

**Diagnostics**:
```javascript
// Check file size
const maxSize = 2 * 1024 * 1024 * 1024; // 2GB
console.log(file.size <= maxSize);

// Check storage quota
navigator.storage.estimate().then(estimate => {
  console.log({
    usage: estimate.usage,
    quota: estimate.quota,
    percentUsed: (estimate.usage / estimate.quota * 100).toFixed(2) + '%'
  });
});
```

**Solutions**:

1. **File Too Large**:
   - Maximum file size: 2GB
   - Compress file or split into parts
   - Use external service for larger files

2. **Storage Full**:
   - Check storage quota (see diagnostic above)
   - Clear old files/messages
   - Free up disk space

3. **Network Interruption**:
   - Check connection stability
   - Resume upload if supported
   - Or retry upload

4. **Unsupported File Type**:
   - Verify file type is supported
   - Rename file with correct extension
   - Compress into ZIP if needed

### Issue: File Download Fails

**Symptoms**:
- Download doesn't start
- Download progress stuck
- "Download failed" error

**Diagnostics**:
```javascript
// Check blob availability
// Open Developer Tools → Network tab
// Look for blob-storage requests
// Check status codes

// Check storage quota
navigator.storage.estimate().then(console.log);
```

**Solutions**:

1. **File Expired**:
   - Files on relay expire after 7 days
   - Ask sender to re-send
   - Or transfer via P2P

2. **Storage Full**:
   - Free up disk space
   - Clear browser cache
   - Delete old downloads

3. **Network Interruption**:
   - Resume download if supported
   - Or retry download
   - Check connection stability

### Issue: Slow File Transfer

**Symptoms**:
- Transfer takes very long
- Speed is much slower than expected
- Progress bar moves slowly

**Diagnostics**:
```bash
# Test network speed
curl -o /dev/null https://speed.cloudflare.com/__down?bytes=100000000

# Check latency
ping 8.8.8.8
```

**Solutions**:

1. **Network Congestion**:
   - Pause other downloads
   - Close bandwidth-heavy apps
   - Try at different time

2. **Relay vs P2P**:
   - P2P is faster but requires direct connection
   - Relay is slower but more reliable
   - Check connection indicator

3. **Large File**:
   - Expected for multi-GB files
   - Chunked transfer provides resume capability
   - Be patient, don't interrupt

## Encryption Errors

### Issue: "Encryption failed" Error

**Symptoms**:
- Error when sending message
- Message composer shows error
- Can't send any messages

**Diagnostics**:
```javascript
// Check crypto availability
console.log({
  webCrypto: !!window.crypto.subtle,
  getRandomValues: !!window.crypto.getRandomValues
});

// Check keys
console.log({
  identityKeys: !!localStorage.getItem('identity_keys'),
  deviceId: localStorage.getItem('device_id')
});
```

**Solutions**:

1. **Browser Not Supported**:
   - Update browser to latest version
   - Use supported browser (Chrome, Firefox, Safari, Edge)
   - Enable JavaScript

2. **Keys Not Generated**:
   - Go to Settings → Security
   - Click "Create Identity"
   - Wait for key generation to complete

3. **Corrupted Keys**:
   - Settings → Security → Backup & Restore
   - Restore from backup
   - Or create new identity (will lose contacts)

### Issue: "Decryption failed" Error

**Symptoms**:
- Can't read received messages
- Messages show as gibberish
- Red lock icon

**Solutions**:

1. **Out of Sync Session**:
   - Ask contact to send new message
   - Ratchet will re-sync
   - Or re-establish session

2. **Key Mismatch**:
   - Verify fingerprint with contact
   - If mismatch, possible MITM attack
   - Re-pair with contact in person

3. **Corrupted Message**:
   - Message may be corrupted in transit
   - Ask contact to re-send
   - Check network stability

## Performance Issues

### Issue: Application is Slow

**Symptoms**:
- UI lag and stuttering
- Slow scrolling in messages
- High CPU usage

**Diagnostics**:
```javascript
// Check message count
indexedDB.databases().then(dbs => {
  const request = indexedDB.open('SecureChatDB');
  request.onsuccess = (event) => {
    const db = event.target.result;
    const transaction = db.transaction(['messages'], 'readonly');
    const store = transaction.objectStore('messages');
    const countRequest = store.count();
    countRequest.onsuccess = () => {
      console.log('Message count:', countRequest.result);
    };
  };
});

// Check browser performance
console.log(performance.memory); // Chrome only
```

**Solutions**:

1. **Too Many Messages**:
   - Archive old conversations
   - Settings → Storage → Clear Old Messages
   - Export important chats first

2. **Low System Resources**:
   - Close other tabs/apps
   - Restart browser
   - Upgrade RAM if possible

3. **Browser Extensions**:
   - Disable unnecessary extensions
   - Try incognito mode
   - Check for conflicting extensions

### Issue: High Memory Usage

**Symptoms**:
- Browser using lots of RAM
- System becomes slow
- "Out of memory" errors

**Diagnostics**:
```javascript
// Check memory (Chrome only)
if (performance.memory) {
  console.log({
    usedJSHeapSize: (performance.memory.usedJSHeapSize / 1048576).toFixed(2) + ' MB',
    totalJSHeapSize: (performance.memory.totalJSHeapSize / 1048576).toFixed(2) + ' MB',
    jsHeapSizeLimit: (performance.memory.jsHeapSizeLimit / 1048576).toFixed(2) + ' MB'
  });
}
```

**Solutions**:

1. **Clear Cache**:
   - Settings → Storage → Clear Cache
   - Restart browser
   - Reload application

2. **Reduce Active Chats**:
   - Close unused conversations
   - Archive old chats
   - Limit media in view

3. **Browser Update**:
   - Update to latest browser version
   - Try different browser
   - Report memory leak if persistent

## Browser Compatibility

### Supported Browsers

| Browser | Minimum Version | Recommended |
|---------|----------------|-------------|
| Chrome  | 90+            | Latest      |
| Firefox | 88+            | Latest      |
| Safari  | 14+            | Latest      |
| Edge    | 90+            | Latest      |

### Issue: Browser Not Supported

**Symptoms**:
- "Browser not supported" message
- Features don't work
- UI broken

**Solutions**:

1. **Update Browser**:
   - Check for updates
   - Install latest version
   - Restart browser

2. **Use Supported Browser**:
   - Download Chrome, Firefox, or Edge
   - Safari on macOS/iOS
   - Avoid Internet Explorer

3. **Enable Required Features**:
   - Enable JavaScript
   - Enable cookies
   - Enable Web Storage

### Feature Detection

```javascript
// Check required features
const supported = {
  webCrypto: !!window.crypto.subtle,
  indexedDB: !!window.indexedDB,
  webRTC: !!window.RTCPeerConnection,
  serviceWorker: 'serviceWorker' in navigator,
  notifications: 'Notification' in window,
  webSockets: 'WebSocket' in window
};

console.log('Supported features:', supported);

const allSupported = Object.values(supported).every(v => v);
console.log('All features supported:', allSupported);
```

## Common Error Messages

### "Failed to generate keys"

**Cause**: Web Crypto API not available or failed

**Solutions**:
- Use HTTPS (required for crypto API)
- Update browser
- Check browser compatibility
- Disable extensions interfering with crypto

### "Device verification failed"

**Cause**: Fingerprint mismatch or network error

**Solutions**:
- Verify fingerprint carefully
- Check network connection
- Re-scan QR code
- Try manual pairing

### "Session expired"

**Cause**: Encryption session timed out or corrupted

**Solutions**:
- Re-establish session with contact
- Send new message to re-sync
- Re-pair if necessary

### "Storage quota exceeded"

**Cause**: Browser storage full

**Solutions**:
- Clear old messages/files
- Free up disk space
- Increase browser storage quota
- Export and delete old chats

### "Network timeout"

**Cause**: Connection took too long

**Solutions**:
- Check internet connection
- Try again
- Increase timeout in settings
- Use different network

### "Invalid signature"

**Cause**: Message authentication failed

**Solutions**:
- Possible MITM attack - verify with contact
- Message corrupted - ask for re-send
- Re-establish secure session

---

## Still Need Help?

If none of these solutions work:

1. **Check Documentation**: docs.securechat.example
2. **Community Forum**: forum.securechat.example
3. **GitHub Issues**: github.com/securechat/issues
4. **Email Support**: support@securechat.example

**Include in Support Request**:
- Operating system and version
- Browser and version
- Error messages (exact text)
- Steps to reproduce
- Screenshots (if relevant)
- Console logs (Developer Tools → Console)

**Version**: 1.0.0  
**Last Updated**: 2025-01-09
