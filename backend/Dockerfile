FROM node:26-alpine AS build
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend ./
COPY database /app/database
RUN npm run build && npm prune --omit=dev

FROM node:26-alpine
WORKDIR /app/backend
ENV NODE_ENV=production
COPY --from=build /app/backend/package*.json ./
COPY --from=build /app/backend/node_modules ./node_modules
COPY --from=build /app/backend/dist ./dist
COPY --from=build /app/database /app/database
USER node
CMD ["node", "dist/api-server.js"]
