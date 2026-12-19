FROM node:22-bookworm-slim
ENV PLAYWRIGHT_BROWSERS_PATH=/opt/browsers DIFFSHOT_CONTAINER=1 DIFFSHOT_DATA=/data PORT=4317
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npx playwright install --with-deps chromium && mkdir /data && chown node:node /data
COPY *.js ./
COPY public public
COPY demo demo
USER node
EXPOSE 4317
CMD ["node","server.js"]
