FROM node:24-alpine AS build
WORKDIR /auth-server
COPY auth-server/package*.json ./
RUN npm ci
COPY auth-server/ ./
RUN npm run build

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /auth-server
COPY auth-server/package*.json ./
RUN npm ci --omit=dev
COPY --from=build /auth-server/dist ./dist
EXPOSE 3002
CMD ["node", "dist/main.js"]
