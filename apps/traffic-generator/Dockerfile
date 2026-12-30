# Build from the monorepo root: docker build -f apps/traffic-generator/Dockerfile .
FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS build
WORKDIR /repo
RUN npm install --global pnpm@12.10.1 --no-audit --no-fund --allow-scripts=pnpm
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml ./
COPY packages/shop-client/package.json ./packages/shop-client/package.json
COPY packages/shop-client/src/index.mjs ./packages/shop-client/src/index.mjs
COPY apps/traffic-generator/package.json ./apps/traffic-generator/package.json
COPY apps/traffic-generator/src/index.mjs ./apps/traffic-generator/src/index.mjs
RUN pnpm install --frozen-lockfile --ignore-scripts \
 && pnpm --filter @orblane-demo/traffic-generator deploy --prod --config.inject-workspace-packages=true --frozen-lockfile --ignore-scripts /out

FROM gcr.io/distroless/nodejs26-debian13:nonroot@sha256:1999add58ac3e8267655ac284abb7a518edd4bc39c2d41fa77beb50844421661
WORKDIR /app
COPY --from=build /out ./
USER 65532:65532
CMD ["src/index.mjs"]
