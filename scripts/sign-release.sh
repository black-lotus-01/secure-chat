#!/bin/bash
set -euo pipefail

# Release Signing Script for SecureChat
# Signs releases with GPG for verification

VERSION=${1:-}
if [ -z "$VERSION" ]; then
  echo "Usage: $0 <version>"
  echo "Example: $0 v1.0.0"
  exit 1
fi

echo "🔐 Signing release $VERSION..."

# Check for GPG key
if ! gpg --list-secret-keys > /dev/null 2>&1; then
  echo "❌ Error: No GPG key found"
  echo "Please set up a GPG key first:"
  echo "  gpg --full-generate-key"
  exit 1
fi

# Check if build exists
if [ ! -d "dist" ]; then
  echo "❌ Error: dist/ directory not found"
  echo "Please run the build first:"
  echo "  npm run build"
  exit 1
fi

# Create release archive
ARCHIVE_NAME="securechat-${VERSION}.tar.gz"
echo "📦 Creating release archive..."
tar -czf "$ARCHIVE_NAME" dist/

# Generate checksums
echo "📝 Generating checksums..."
sha256sum "$ARCHIVE_NAME" > "${ARCHIVE_NAME}.sha256"

# Sign the archive
echo "✍️  Signing release..."
gpg --armor --detach-sign "$ARCHIVE_NAME"

# Sign the checksums
gpg --armor --detach-sign "${ARCHIVE_NAME}.sha256"

# Verify signatures
echo "🔍 Verifying signatures..."
gpg --verify "${ARCHIVE_NAME}.asc" "$ARCHIVE_NAME"
gpg --verify "${ARCHIVE_NAME}.sha256.asc" "${ARCHIVE_NAME}.sha256"

# Create release notes
cat > "RELEASE_NOTES_${VERSION}.md" <<EOF
# SecureChat Release $VERSION

## Release Files

- \`$ARCHIVE_NAME\` - Release archive
- \`${ARCHIVE_NAME}.asc\` - GPG signature
- \`${ARCHIVE_NAME}.sha256\` - SHA256 checksum
- \`${ARCHIVE_NAME}.sha256.asc\` - GPG signature of checksum

## Verification

### Verify GPG Signature

\`\`\`bash
gpg --verify ${ARCHIVE_NAME}.asc $ARCHIVE_NAME
\`\`\`

### Verify Checksum

\`\`\`bash
sha256sum -c ${ARCHIVE_NAME}.sha256
\`\`\`

## Installation

\`\`\`bash
# Extract archive
tar -xzf $ARCHIVE_NAME

# Deploy files from dist/ directory
\`\`\`

## GPG Public Key

Import the signing key:

\`\`\`bash
gpg --keyserver keys.openpgp.org --recv-keys [KEY_ID]
\`\`\`

Or download from: https://securechat.example/gpg-key.asc

---

**Release Date**: $(date -u +%Y-%m-%d)  
**Git Commit**: $(git rev-parse HEAD 2>/dev/null || echo 'unknown')
EOF

echo "✅ Release signed successfully!"
echo ""
echo "📦 Release files:"
echo "  - $ARCHIVE_NAME"
echo "  - ${ARCHIVE_NAME}.asc (signature)"
echo "  - ${ARCHIVE_NAME}.sha256 (checksum)"
echo "  - ${ARCHIVE_NAME}.sha256.asc (checksum signature)"
echo "  - RELEASE_NOTES_${VERSION}.md"
echo ""
echo "🚀 Next steps:"
echo "  1. Upload release files to GitHub/hosting"
echo "  2. Publish release notes"
echo "  3. Announce release to users"
