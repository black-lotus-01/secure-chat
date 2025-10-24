# SecureChat P2P E2EE - Deployment Runbook

## Table of Contents
1. [Prerequisites](#prerequisites)
2. [Build Process](#build-process)
3. [Deployment Options](#deployment-options)
4. [Configuration](#configuration)
5. [Health Checks](#health-checks)
6. [Monitoring](#monitoring)
7. [Rollback Procedures](#rollback-procedures)
8. [Troubleshooting](#troubleshooting)

## Prerequisites

### System Requirements

**Development**:
- Node.js 18.x or 20.x
- npm 9+ or bun
- Git
- 4GB RAM minimum
- 10GB disk space

**Production**:
- Docker 20.10+
- Docker Compose 2.x
- 2GB RAM minimum
- 20GB disk space
- SSL certificate (for HTTPS)

### External Services

1. **Supabase Project**:
   - Project ID: `ifdldioalyajfkajjuzq`
   - Anon Key configured
   - Database migrations applied
   - Edge functions deployed

2. **Domain & DNS**:
   - Domain name configured
   - DNS records pointing to server
   - SSL/TLS certificate

## Build Process

### Development Build

```bash
# Clone repository
git clone https://github.com/yourusername/securechat.git
cd securechat

# Install dependencies
npm ci

# Run tests
npm test

# Start development server
npm run dev
```

Access at: `http://localhost:8080`

### Production Build

```bash
# Install dependencies (production only)
npm ci --only=production

# Run linting
npm run lint

# Run type checking
npm run type-check

# Run tests
npm test

# Build application
npm run build

# Output in dist/ directory
```

### Reproducible Builds

For deterministic builds:

```bash
# Use lock file
npm ci

# Set NODE_ENV
export NODE_ENV=production

# Disable telemetry
export DISABLE_TELEMETRY=1

# Build
npm run build

# Generate checksum
sha256sum dist/index.html > dist/CHECKSUMS.txt
```

### Build Verification

```bash
# Verify build output
ls -lah dist/

# Check for source maps (should not be in production)
find dist/ -name "*.map"

# Verify index.html
cat dist/index.html | grep -i "script"

# Test build locally
npm run preview
```

## Deployment Options

### Option 1: Docker Deployment (Recommended)

#### Build Docker Image

```bash
# Build image
docker build -t securechat:latest .

# Tag for registry
docker tag securechat:latest registry.example.com/securechat:v1.0.0

# Push to registry
docker push registry.example.com/securechat:v1.0.0
```

#### Run Container

```bash
# Run with Docker
docker run -d \
  --name securechat \
  -p 8080:8080 \
  --restart unless-stopped \
  --security-opt=no-new-privileges:true \
  --read-only \
  --tmpfs /tmp \
  --tmpfs /var/cache/nginx \
  --tmpfs /var/run \
  securechat:latest

# Verify container is running
docker ps | grep securechat

# Check logs
docker logs securechat

# Check health
docker exec securechat wget -qO- http://localhost:8080/health
```

#### Docker Compose

```bash
# Start services
docker-compose up -d

# Check status
docker-compose ps

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### Option 2: Static Hosting

#### Netlify

```bash
# Install Netlify CLI
npm install -g netlify-cli

# Login
netlify login

# Deploy
netlify deploy --prod --dir=dist
```

#### Vercel

```bash
# Install Vercel CLI
npm install -g vercel

# Login
vercel login

# Deploy
vercel --prod
```

#### AWS S3 + CloudFront

```bash
# Build
npm run build

# Sync to S3
aws s3 sync dist/ s3://your-bucket-name/ --delete

# Invalidate CloudFront cache
aws cloudfront create-invalidation \
  --distribution-id YOUR_DIST_ID \
  --paths "/*"
```

### Option 3: Traditional Server

#### Nginx Configuration

```nginx
server {
    listen 80;
    server_name securechat.example.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name securechat.example.com;
    
    ssl_certificate /etc/ssl/certs/securechat.crt;
    ssl_certificate_key /etc/ssl/private/securechat.key;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    
    root /var/www/securechat/dist;
    index index.html;
    
    # Security headers
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    
    # SPA routing
    location / {
        try_files $uri $uri/ /index.html;
    }
    
    # Cache static assets
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
    
    # Health check
    location /health {
        access_log off;
        return 200 "healthy\n";
        add_header Content-Type text/plain;
    }
}
```

Deploy:

```bash
# Copy files
scp -r dist/* user@server:/var/www/securechat/dist/

# Reload nginx
ssh user@server "sudo nginx -t && sudo systemctl reload nginx"
```

## Configuration

### Environment Variables

No environment variables needed for frontend (uses hardcoded Supabase URLs).

For custom deployments, you can configure:

```bash
# Supabase (if using different project)
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### Build-time Configuration

Edit `src/integrations/supabase/client.ts`:

```typescript
const supabaseUrl = "https://ifdldioalyajfkajjuzq.supabase.co";
const supabaseKey = "your-anon-key";
```

### Runtime Configuration

No runtime configuration needed. All settings are user-configurable in UI.

## Health Checks

### Application Health

```bash
# HTTP health check
curl http://localhost:8080/health

# Expected response
# HTTP 200 OK
# "healthy"
```

### Container Health

```bash
# Docker health check
docker inspect --format='{{.State.Health.Status}}' securechat

# Expected: "healthy"
```

### Service Dependencies

```bash
# Check Supabase connectivity
curl -H "apikey: YOUR_ANON_KEY" \
  https://ifdldioalyajfkajjuzq.supabase.co/rest/v1/

# Expected: HTTP 200
```

## Monitoring

### Metrics to Monitor

1. **Application Metrics**:
   - Response time (p50, p95, p99)
   - Error rate
   - Request count
   - Active connections

2. **System Metrics**:
   - CPU usage
   - Memory usage
   - Disk I/O
   - Network I/O

3. **Container Metrics** (Docker):
   - Container restart count
   - Health check failures
   - Resource limits

### Logging

#### Application Logs

```bash
# Docker
docker logs -f securechat

# Docker Compose
docker-compose logs -f

# System logs
journalctl -u nginx -f
```

#### Log Levels

- **ERROR**: Application errors, requires immediate attention
- **WARN**: Warning conditions, should be reviewed
- **INFO**: Informational messages
- **DEBUG**: Detailed debug information (dev only)

### Alerting

Set up alerts for:

- [ ] High error rate (>1%)
- [ ] Slow response time (>2s p95)
- [ ] High CPU usage (>80%)
- [ ] High memory usage (>80%)
- [ ] Container restarts
- [ ] Health check failures
- [ ] SSL certificate expiry (<30 days)

## Rollback Procedures

### Docker Rollback

```bash
# Stop current container
docker stop securechat
docker rm securechat

# Run previous version
docker run -d \
  --name securechat \
  -p 8080:8080 \
  --restart unless-stopped \
  registry.example.com/securechat:v0.9.0

# Verify
curl http://localhost:8080/health
```

### Docker Compose Rollback

```bash
# Edit docker-compose.yml, change image tag
# image: securechat:v0.9.0

# Restart services
docker-compose up -d

# Verify
docker-compose ps
```

### Static Hosting Rollback

#### Netlify

```bash
# List deployments
netlify deploy:list

# Rollback to specific deploy
netlify rollback [DEPLOY_ID]
```

#### Vercel

```bash
# List deployments
vercel ls

# Promote previous deployment
vercel promote [DEPLOYMENT_URL]
```

### Git Rollback

```bash
# Revert to previous commit
git revert HEAD

# Or reset to specific commit
git reset --hard [COMMIT_SHA]

# Rebuild and redeploy
npm run build
./deploy.sh
```

## Troubleshooting

### Common Issues

#### 1. Container Won't Start

**Symptoms**: Container exits immediately

**Debug**:
```bash
# Check logs
docker logs securechat

# Try running interactively
docker run -it --rm securechat:latest /bin/sh

# Check image
docker inspect securechat:latest
```

**Solutions**:
- Verify image was built correctly
- Check file permissions
- Ensure port 8080 is available

#### 2. Connection to Supabase Fails

**Symptoms**: API errors, failed requests

**Debug**:
```bash
# Test connectivity
curl https://ifdldioalyajfkajjuzq.supabase.co

# Check DNS
nslookup ifdldioalyajfkajjuzq.supabase.co

# Test with API key
curl -H "apikey: YOUR_KEY" \
  https://ifdldioalyajfkajjuzq.supabase.co/rest/v1/
```

**Solutions**:
- Verify Supabase project is active
- Check API keys are correct
- Verify network connectivity
- Check firewall rules

#### 3. WebRTC Connections Fail

**Symptoms**: Can't connect to contacts, P2P fails

**Debug**:
- Check browser console for WebRTC errors
- Verify STUN servers are accessible
- Check NAT/firewall configuration

**Solutions**:
- Configure TURN server for NAT traversal
- Update STUN server list
- Check router settings

#### 4. High Memory Usage

**Symptoms**: Container OOM killed, slow performance

**Debug**:
```bash
# Check memory usage
docker stats securechat

# Check nginx worker processes
docker exec securechat ps aux
```

**Solutions**:
- Increase container memory limit
- Reduce nginx worker processes
- Enable gzip compression
- Implement caching

#### 5. SSL Certificate Issues

**Symptoms**: HTTPS errors, browser warnings

**Debug**:
```bash
# Check certificate
openssl s_client -connect securechat.example.com:443

# Check expiry
openssl x509 -in cert.pem -noout -dates
```

**Solutions**:
- Renew certificate
- Verify certificate chain
- Check certificate permissions
- Update nginx configuration

### Emergency Procedures

#### Critical Service Down

1. **Assess Impact**:
   - Check monitoring dashboards
   - Review error logs
   - Identify affected users

2. **Immediate Actions**:
   - Enable maintenance mode (if available)
   - Notify users via status page
   - Rollback to last known good version

3. **Recovery**:
   - Identify root cause
   - Apply fix
   - Verify fix in staging
   - Deploy to production
   - Monitor closely

4. **Post-Incident**:
   - Write incident report
   - Conduct post-mortem
   - Update runbooks
   - Implement preventive measures

#### Data Loss Event

1. **Stop Services**: Prevent further data loss
2. **Assess Damage**: Determine extent of loss
3. **Restore from Backup**: Use most recent backup
4. **Verify Integrity**: Check restored data
5. **Resume Services**: Bring system back online
6. **Notify Users**: Inform affected users

## Deployment Checklist

### Pre-Deployment

- [ ] Code reviewed and approved
- [ ] Tests passing (unit, integration, e2e)
- [ ] Security scan passed
- [ ] Dependency audit clean
- [ ] Documentation updated
- [ ] Changelog updated
- [ ] Version bumped
- [ ] Release notes prepared

### Deployment

- [ ] Backup current version
- [ ] Build new version
- [ ] Verify build integrity
- [ ] Deploy to staging
- [ ] Smoke test staging
- [ ] Deploy to production
- [ ] Verify health checks
- [ ] Monitor for errors

### Post-Deployment

- [ ] Verify application is accessible
- [ ] Check error rates
- [ ] Monitor performance metrics
- [ ] Review logs for errors
- [ ] Test critical user flows
- [ ] Announce deployment
- [ ] Update status page

### Rollback Checklist

- [ ] Identify issue requiring rollback
- [ ] Notify team of rollback
- [ ] Stop current version
- [ ] Deploy previous version
- [ ] Verify health checks
- [ ] Test critical functionality
- [ ] Monitor for issues
- [ ] Document rollback reason

---

**Document Version**: 1.0.0  
**Last Updated**: 2025-01-09  
**Maintained By**: DevOps Team

For deployment support: devops@securechat.example
