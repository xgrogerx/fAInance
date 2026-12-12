# Backend (Express + Prisma). При старте применяет миграции базы
# Полный образ node:22: в нём уже есть openssl, который нужен Prisma
FROM node:22
WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN npm ci
COPY . .
ENV NODE_ENV=production PORT=4000
EXPOSE 4000
CMD ["npm", "start"]
