# Vendor-neutral image for either app. Build with:
#   docker build -f deploy/Dockerfile --build-arg APP=shop -t pharmacy-shop .
#   docker build -f deploy/Dockerfile --build-arg APP=care -t pharmacy-care .
# The bundled mock providers refuse to start with NODE_ENV=production: real providers
# must be configured before this image can serve traffic (see DEPLOYMENT.md).
FROM node:24-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/ui/package.json packages/ui/
COPY apps/shop/package.json apps/shop/
COPY apps/care/package.json apps/care/
RUN npm ci --ignore-scripts

FROM deps AS build
ARG APP
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build -w @app/${APP}

FROM node:24-alpine AS run
ARG APP
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
WORKDIR /app
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /repo/apps/${APP}/.next/standalone ./
COPY --from=build --chown=app:app /repo/apps/${APP}/.next/static ./apps/${APP}/.next/static
COPY --from=build --chown=app:app /repo/apps/${APP}/drizzle ./apps/${APP}/drizzle
USER app
EXPOSE 3000
WORKDIR /app/apps/${APP}
CMD ["node", "server.js"]
