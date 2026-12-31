# Builds the site, then serves the built files with Caddy. Nothing from the build tools ends up in the final image.
# Both base images are pinned by digest, so a rebuild cannot pick up a changed image by surprise.
# To update: docker buildx imagetools inspect <name:tag>, then replace the digest (pinned 2026-12-24).
FROM node:24-alpine@sha256:deb5d6677935319519001805859a80efb24b45a7e9e291f574809f3b938eba6f AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
COPY deploy/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
EXPOSE 80 443
