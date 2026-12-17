FROM node:26.13.1-bookworm-slim AS build
WORKDIR /app
RUN npm install --global npm@12.2.3
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:26.13.1-bookworm-slim AS runtime
ENV NODE_ENV=production
ENV HOST=0.0.0.0
WORKDIR /app
RUN npm install --global npm@12.2.3
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && install -d -o node -g node -m 0700 /app/.data
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/dist-server ./dist-server
COPY --chown=node:node app.cjs firebase-applet-config.json ./
USER node
EXPOSE 3000
CMD ["node", "app.cjs"]
