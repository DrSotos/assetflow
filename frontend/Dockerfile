FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci
COPY . .
RUN VITE_API_BASE_URL=/api/v1 npm run build

FROM nginx/nginx-unprivileged:stable-alpine
ARG SOURCE_URL
LABEL org.opencontainers.image.source=$SOURCE_URL
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/
EXPOSE 8080
