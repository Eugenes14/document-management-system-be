FROM oven/bun:1

WORKDIR /app

COPY package.json bun.lock ./

RUN bun install

COPY . .

ENV NODE_ENV=development

EXPOSE 8080

CMD ["bun", "run", "start:dev"]