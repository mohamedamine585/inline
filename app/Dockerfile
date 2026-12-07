FROM node:24-alpine AS build
WORKDIR /workspace
COPY app/package*.json ./app/
COPY engine/packages/inline ./engine/packages/inline
WORKDIR /workspace/app
RUN npm ci --install-links
COPY app/ ./
RUN npm run build

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /workspace
COPY app/package*.json ./app/
COPY engine/packages/inline ./engine/packages/inline
WORKDIR /workspace/app
RUN npm ci --omit=dev --install-links
COPY --from=build /workspace/app/dist ./dist
EXPOSE 3001
CMD ["node", "dist/main.js"]
