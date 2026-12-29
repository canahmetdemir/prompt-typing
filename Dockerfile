# syntax=docker/dockerfile:1
FROM node:24.24.0-alpine3.25 AS build
WORKDIR /app
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund
COPY . .
# İçerik onayı tamamlanana kadar build:release bilerek hata verir; o zamana dek --build-arg BUILD_SCRIPT=build.
ARG BUILD_SCRIPT=build:release
RUN npm run "$BUILD_SCRIPT"

FROM caddy:2.11.9-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
USER 1000:1000
EXPOSE 80
