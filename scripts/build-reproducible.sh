#!/bin/bash
set -euo pipefail

# Reproducible Build Script for SecureChat
# Ensures deterministic builds for verification

echo "🔨 Starting reproducible build..."

# Set environment variables for reproducibility
export NODE_ENV=production
export DISABLE_TELEMETRY=1
export SOURCE_DATE_EPOCH=0

# Clean previous builds
echo "🧹 Cleaning previous builds..."
rm -rf dist/
rm -rf node_modules/

# Install exact versions from lock file
echo "📦 Installing dependencies..."
npm ci --prefer-offline --no-audit

# Verify dependencies haven't changed
echo "🔍 Verifying dependencies..."
npm audit --audit-level=high

# Run type checking
echo "🔍 Type checking..."
npm run type-check

# Run linting
echo "🔍 Linting..."
npm run lint

# Run tests
echo "🧪 Running tests..."
npm test -- --run

# Build application
echo "🏗️  Building application..."
npm run build

# Generate checksums
echo "📝 Generating checksums..."
cd dist
find . -type f -exec sha256sum {} \; | sort -k 2 > ../CHECKSUMS.txt
cd ..

# Create build metadata
echo "📋 Creating build metadata..."
cat > dist/BUILD_INFO.json <<EOF
{
  "version": "$(node -p "require('./package.json').version")",
  "buildDate": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "nodeVersion": "$(node --version)",
  "npmVersion": "$(npm --version)",
  "gitCommit": "$(git rev-parse HEAD 2>/dev/null || echo 'unknown')",
  "gitBranch": "$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo 'unknown')"
}
EOF

echo "✅ Reproducible build complete!"
echo "📦 Output directory: dist/"
echo "📝 Checksums saved to: CHECKSUMS.txt"
echo ""
echo "To verify this build:"
echo "  1. Run this script on another machine"
echo "  2. Compare CHECKSUMS.txt files"
echo "  3. They should be identical"
