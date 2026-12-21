FROM node:24-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY tsconfig.json ./
COPY src ./src
COPY images/NounIQ-Logo-Pack ./images/NounIQ-Logo-Pack
COPY images/mail ./images/mail
COPY scripts ./scripts
COPY test ./test
COPY demos/guides ./demos/guides
COPY demos/intros.mjs ./demos/intros.mjs
COPY db ./db
RUN npm run check
RUN npm run build
RUN install -d -o nobody -g nogroup -m 0700 /var/lib/nouniq-auth
RUN install -d -o node -g node -m 0700 /var/lib/nouniq-receipts
RUN install -d -o 999 -g 999 -m 0700 /var/lib/nouniq-backups
USER node
CMD ["npm","test"]
