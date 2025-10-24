# Manual Testing Guide - SecureChat P2P E2EE

This guide provides comprehensive manual testing procedures for SecureChat. Follow these test cases to verify all functionality works correctly.

## Prerequisites

- Two devices (computers, tablets, or phones) on the same network
- Chrome, Firefox, or Safari browser (latest version)
- Access to the SecureChat application on both devices

## Test Environment Setup

1. Clear browser cache and storage on both devices
2. Ensure both devices are on the same WiFi network
3. Open browser developer console to monitor for errors
4. Note device names for identification

---

## 1. Two-Device Pairing Tests

### Test 1.1: Basic Pairing Flow

**Objective:** Verify devices can pair using QR code

**Steps:**
1. Device A: Open SecureChat and create new identity
   - Enter device name "Device A"
   - Click "Create Identity"
   - Verify identity creation confirmation

2. Device A: Navigate to "Add Contact"
   - Click "Generate QR Code"
   - Verify QR code displays

3. Device B: Open SecureChat and create identity "Device B"
   - Navigate to "Add Contact"
   - Click "Scan QR Code"
   - Point camera at Device A's QR code

4. Device B: Verify contact appears in list
   - Contact name should be "Device A"
   - Status should show "Not Verified"

5. Device A: Accept pairing request
   - Verify "Device B" appears in contacts

**Expected Result:** Both devices show each other in contacts list

**Pass/Fail:** ☐

---

### Test 1.2: Fingerprint Verification

**Objective:** Verify SAS fingerprint matching

**Steps:**
1. Complete basic pairing (Test 1.1)
2. Device A: Click on "Device B" contact
   - Open contact profile
   - View fingerprint display

3. Device B: Open "Device A" contact profile
   - View fingerprint display

4. Compare fingerprints on both devices
   - Fingerprints should match exactly
   - Format: XX-XX-XX-XX-XX-XX

5. Device A: Click "Verify Contact"
6. Device B: Click "Verify Contact"

**Expected Result:** 
- Fingerprints match on both devices
- Contacts marked as "Verified" with badge

**Pass/Fail:** ☐

---

### Test 1.3: Invalid Pairing Attempts

**Objective:** Verify error handling for invalid pairing

**Steps:**
1. Device A: Create identity
2. Device B: Manually enter invalid device ID
3. Attempt to add contact
4. Verify error message displays

**Expected Result:** Clear error message, no crash

**Pass/Fail:** ☐

---

## 2. Message Exchange Verification

### Test 2.1: Basic Text Messages

**Objective:** Verify encrypted message exchange

**Steps:**
1. Complete pairing (Test 1.1)
2. Device A: Open conversation with Device B
3. Device A: Type "Hello from Device A"
4. Click Send
5. Device B: Verify message appears
   - Check content: "Hello from Device A"
   - Check sender: "Device A"
   - Check timestamp is recent

6. Device B: Reply "Hello from Device B"
7. Device A: Verify reply received

**Expected Result:** 
- Messages appear on both devices
- Correct sender identification
- Accurate timestamps
- Delivery receipts show "Delivered"

**Pass/Fail:** ☐

---

### Test 2.2: Message Status Indicators

**Objective:** Verify delivery and read receipts

**Steps:**
1. Device A: Send message to Device B
2. Observe status changes:
   - Initially: Clock icon (Pending)
   - After send: Single check (Sent)
   - After delivery: Double check (Delivered)

3. Device B: Open conversation
4. Device A: Verify status changes to double check with color (Read)

**Expected Result:** Status indicators update correctly through all states

**Pass/Fail:** ☐

---

### Test 2.3: Typing Indicators

**Objective:** Verify real-time typing indicators

**Steps:**
1. Device A: Open conversation with Device B
2. Device B: Start typing (don't send)
3. Device A: Observe typing indicator
   - Should show "Device B is typing..."
   - Should appear within 2 seconds

4. Device B: Stop typing (wait 3 seconds)
5. Device A: Verify indicator disappears

**Expected Result:** 
- Typing indicator appears quickly
- Disappears when typing stops
- Shows correct contact name

**Pass/Fail:** ☐

---

### Test 2.4: Message Reactions

**Objective:** Verify emoji reactions work

**Steps:**
1. Device A: Send a message
2. Device B: Long-press or click reaction button
3. Select emoji (👍)
4. Device A: Verify reaction appears on message
5. Device A: Add different reaction (❤️)
6. Device B: Verify both reactions visible

**Expected Result:** 
- Reactions appear in real-time
- Multiple reactions supported
- Reaction counts accurate

**Pass/Fail:** ☐

---

### Test 2.5: Reply to Messages

**Objective:** Verify reply-to functionality

**Steps:**
1. Device A: Send "Original message"
2. Device B: Click "Reply" on message
3. Type "This is a reply"
4. Send message
5. Device A: Verify reply shows:
   - Reply indicator
   - Link to original message
   - Clicking jumps to original

**Expected Result:** Reply chain visible and navigable

**Pass/Fail:** ☐

---

## 3. File Transfer Tests

### Test 3.1: Small File Transfer (<5MB)

**Objective:** Verify small file transfer

**Steps:**
1. Device A: Prepare test file (2MB image)
2. Click attachment button
3. Select image file
4. Wait for upload
5. Device B: Verify file appears as thumbnail
6. Click to download
7. Verify file opens correctly

**Expected Result:** 
- File transfers successfully
- Thumbnail generated
- File intact on download

**Pass/Fail:** ☐

---

### Test 3.2: Large File Transfer (>50MB)

**Objective:** Verify large file handling with chunking

**Steps:**
1. Device A: Prepare 100MB video file
2. Initiate transfer
3. Observe progress bar
   - Should show percentage
   - Should show transfer speed
   - Should show ETA

4. Wait for completion (may take 5-10 minutes)
5. Device B: Verify file received
6. Download and verify file integrity

**Expected Result:** 
- Large file transfers successfully
- Progress indicators accurate
- File integrity maintained

**Pass/Fail:** ☐

---

### Test 3.3: Multiple File Types

**Objective:** Verify various file types supported

**Test files:**
- ☐ Image (JPEG, PNG, WebP)
- ☐ Video (MP4, WebM)
- ☐ Audio (MP3, OGG)
- ☐ Document (PDF, TXT)
- ☐ Archive (ZIP)

**Steps:** For each file type:
1. Device A: Send file
2. Device B: Receive and verify
3. Check preview/thumbnail
4. Download and open

**Expected Result:** All file types transfer and display correctly

**Pass/Fail:** ☐

---

### Test 3.4: Transfer Pause and Resume

**Objective:** Verify transfer can be paused and resumed

**Steps:**
1. Device A: Start large file transfer (50MB+)
2. Wait for 20% completion
3. Click "Pause" button
4. Verify transfer stops
5. Wait 10 seconds
6. Click "Resume"
7. Verify transfer continues from 20%

**Expected Result:** 
- Transfer pauses immediately
- Resume continues from same point
- No data loss

**Pass/Fail:** ☐

---

### Test 3.5: Transfer Cancellation

**Objective:** Verify transfer can be cancelled

**Steps:**
1. Device A: Start file transfer
2. Wait for 30% completion
3. Click "Cancel"
4. Verify transfer stops
5. Device B: Verify partial file cleaned up
6. No orphaned chunks in storage

**Expected Result:** Clean cancellation, no storage leaks

**Pass/Fail:** ☐

---

## 4. Offline Delivery Tests

### Test 4.1: Message Queue When Offline

**Objective:** Verify messages queue when recipient offline

**Steps:**
1. Device B: Close browser or disconnect WiFi
2. Device A: Send 5 messages
3. Verify messages show "Pending" status
4. Device B: Reconnect and open app
5. Verify all 5 messages delivered

**Expected Result:** 
- Messages queue locally
- All messages delivered upon reconnection
- Correct order maintained

**Pass/Fail:** ☐

---

### Test 4.2: Offline Message Persistence

**Objective:** Verify queued messages survive app restart

**Steps:**
1. Device B: Go offline
2. Device A: Send message
3. Device A: Close and reopen browser
4. Verify message still in queue
5. Device B: Come online
6. Verify message delivers

**Expected Result:** Queued messages persist across restarts

**Pass/Fail:** ☐

---

### Test 4.3: Relay Server Store-and-Forward

**Objective:** Verify relay server holds messages

**Steps:**
1. Device B: Go completely offline (close app)
2. Device A: Send multiple messages
3. Wait 5 minutes
4. Device B: Come online and open app
5. Verify messages download from relay

**Expected Result:** 
- Relay stores messages
- Messages delivered when recipient returns
- TTL respected (check after 24 hours)

**Pass/Fail:** ☐

---

## 5. Backup and Restore Tests

### Test 5.1: Create Encrypted Backup

**Objective:** Verify backup creation

**Steps:**
1. Device A: Navigate to Settings > Backup
2. Click "Create Backup"
3. Enter strong passphrase (min 12 characters)
4. Confirm passphrase
5. Wait for backup generation
6. Save backup file

**Expected Result:** 
- Backup file created (`.securechat-backup`)
- File size reasonable (compressed)
- Success message displayed

**Pass/Fail:** ☐

---

### Test 5.2: Restore from Backup

**Objective:** Verify backup restoration

**Steps:**
1. Device B: Clear all data (Settings > Advanced > Clear All Data)
2. Navigate to Settings > Backup
3. Click "Restore from Backup"
4. Select backup file
5. Enter passphrase
6. Wait for restoration
7. Verify data restored:
   - Contacts list
   - Message history
   - Settings

**Expected Result:** 
- All data restored correctly
- Encryption keys recovered
- Can send/receive messages immediately

**Pass/Fail:** ☐

---

### Test 5.3: Wrong Passphrase Handling

**Objective:** Verify security of backup encryption

**Steps:**
1. Attempt restore with wrong passphrase
2. Verify clear error message
3. Verify no partial data restoration
4. Try correct passphrase
5. Verify successful restoration

**Expected Result:** 
- Wrong passphrase rejected
- No data corruption
- Clear error messages

**Pass/Fail:** ☐

---

## 6. UX Testing with Non-Tech Users

### Test 6.1: First-Time User Experience

**Objective:** Evaluate ease of use for new users

**Participant Profile:** Non-technical user, never used encrypted messaging

**Tasks:**
1. Create identity
2. Pair with another device
3. Send first message
4. Send an image
5. Verify contact

**Observations:**
- Time to complete: _____ minutes
- Number of help requests: _____
- Confusion points: _____
- Success: ☐ Yes ☐ No

**Notes:**
```
[Record participant feedback here]
```

---

### Test 6.2: Fingerprint Verification UX

**Objective:** Test if users understand fingerprint verification

**Steps:**
1. Ask participant to verify contact
2. Observe without helping
3. Note confusion points
4. Ask comprehension questions

**Questions:**
- "What is the purpose of fingerprint verification?"
- "How do you know if fingerprints match?"
- "What should you do if they don't match?"

**Understanding Level:** ☐ High ☐ Medium ☐ Low

**Notes:**
```
[Record observations]
```

---

### Test 6.3: Error Recovery UX

**Objective:** Test user response to errors

**Scenarios:**
1. Network disconnection during message send
2. File transfer failure
3. Invalid QR code scan

**Observations:**
- User understood error: ☐ Yes ☐ No
- User knew how to recover: ☐ Yes ☐ No
- Error messages helpful: ☐ Yes ☐ No

**Notes:**
```
[Record observations]
```

---

## 7. Performance Tests

### Test 7.1: Large Message History

**Objective:** Verify performance with many messages

**Steps:**
1. Create conversation with 1000+ messages
2. Scroll through history
3. Search messages
4. Load times should be < 2 seconds

**Results:**
- Initial load time: _____ seconds
- Scroll performance: ☐ Smooth ☐ Laggy
- Search speed: _____ seconds

**Pass/Fail:** ☐

---

### Test 7.2: Multiple Active Conversations

**Objective:** Test performance with many contacts

**Steps:**
1. Pair with 10+ contacts
2. Send messages to all
3. Switch between conversations
4. Monitor memory usage

**Results:**
- Switching speed: ☐ Fast ☐ Slow
- Memory usage: _____ MB
- Any crashes: ☐ Yes ☐ No

**Pass/Fail:** ☐

---

## 8. Security Tests

### Test 8.1: Forward Secrecy Verification

**Objective:** Verify keys rotate properly

**Steps:**
1. Device A: Send 10 messages
2. Export ratchet state (dev tools)
3. Send 10 more messages
4. Compare states
5. Verify keys changed

**Expected Result:** 
- Chain keys different
- Cannot decrypt old messages with new keys

**Pass/Fail:** ☐

---

### Test 8.2: Storage Encryption

**Objective:** Verify local data encrypted

**Steps:**
1. Send sensitive message
2. Open browser developer tools
3. Inspect IndexedDB
4. Verify message content encrypted (not readable)

**Expected Result:** All stored data encrypted

**Pass/Fail:** ☐

---

## Test Summary

| Category | Tests Passed | Tests Failed | Pass Rate |
|----------|--------------|--------------|-----------|
| Pairing | ___ / 3 | ___ | ___% |
| Messaging | ___ / 5 | ___ | ___% |
| File Transfer | ___ / 5 | ___ | ___% |
| Offline | ___ / 3 | ___ | ___% |
| Backup | ___ / 3 | ___ | ___% |
| UX | ___ / 3 | ___ | ___% |
| Performance | ___ / 2 | ___ | ___% |
| Security | ___ / 2 | ___ | ___% |
| **TOTAL** | **___ / 26** | **___** | **___%** |

---

## Critical Issues Found

```
[List any critical bugs or security issues discovered during testing]

1. 
2. 
3. 
```

---

## Recommendations

```
[List recommendations for improvements based on testing]

1. 
2. 
3. 
```

---

## Tester Information

- **Tester Name:** _______________
- **Date:** _______________
- **Browser/Version:** _______________
- **Devices Used:** _______________

---

## Notes

```
[Additional notes, observations, or feedback]
```
