# Multi-stage build for OpenShift Virt POC Pre-Req Planner
# Mount a volume or PVC at /data to persist plans.

FROM registry.access.redhat.com/ubi9/nodejs-22:latest AS build
USER 0
WORKDIR /opt/app-root/src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM registry.access.redhat.com/ubi9/nodejs-22:latest
USER 0
WORKDIR /opt/app
COPY --from=build /opt/app-root/src/dist ./dist
COPY --from=build /opt/app-root/src/server ./server
COPY --from=build /opt/app-root/src/shared ./shared
COPY --from=build /opt/app-root/src/node_modules ./node_modules
COPY --from=build /opt/app-root/src/package.json ./package.json

RUN mkdir -p /data/plans \
  && chown -R 1001:0 /data /opt/app \
  && chmod -R g+rwX /data /opt/app

ENV NODE_ENV=production
ENV PORT=8080
ENV DATA_DIR=/data

USER 1001
EXPOSE 8080
VOLUME ["/data"]

CMD ["/opt/app/node_modules/.bin/tsx", "server/index.ts"]
