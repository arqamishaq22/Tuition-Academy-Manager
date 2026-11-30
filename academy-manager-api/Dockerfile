# ============================================================================
# Stage 1: Build & Dependencies
# ============================================================================
FROM node:20-alpine AS dependencies

WORKDIR /app

# Install build dependencies if needed
RUN apk add --no-cache libc6-compat

# Install node dependencies
COPY package*.json ./
RUN npm ci --only=production

# ============================================================================
# Stage 2: Production Runtime
# ============================================================================
FROM node:20-alpine AS runner

WORKDIR /app

# Set production environment
ENV NODE_ENV=production
ENV PORT=5000

# Install dumb-init for reliable PID 1 process & signal handling
RUN apk add --no-cache dumb-init mysql-client

# Copy production node_modules from dependencies stage
COPY --from=dependencies /app/node_modules ./node_modules
COPY package*.json ./
COPY src/ ./src/
COPY database/ ./database/
COPY scripts/ ./scripts/
COPY docs/ ./docs/

# Create uploads and logs directories with proper permissions for non-root user
RUN mkdir -p uploads/students uploads/logos uploads/slips logs backups && \
    chown -R node:node /app

# Switch to non-root user
USER node

# Expose internal HTTP port
EXPOSE 5000

# Start application wrapped in dumb-init for graceful SIGTERM/SIGINT forwarding
ENTRYPOINT ["/usr/bin/dumb-init", "--"]
CMD ["node", "src/server.js"]

