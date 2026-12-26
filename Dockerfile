FROM node:24-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && mkdir /data && chown node:node /data
COPY public ./public
COPY server.js db.js services.js ./
ENV NODE_ENV=production HOST=0.0.0.0 DATA_DIR=/data PORT=3000
VOLUME /data
USER node
EXPOSE 3000
CMD ["node","server.js"]
