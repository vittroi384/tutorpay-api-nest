# 1단계: 빌드 (devDependencies 포함)
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# 2단계: 실행 (dist + 운영 의존성만)
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
EXPOSE 3000
# 시작 시 미적용 마이그레이션을 먼저 적용한 뒤 API 기동
CMD ["npm", "run", "start:prod"]
