# Imagen del frontend de Inventario: compila con Vite y sirve dist/ con nginx (misma base que RRHH).
# nginx redirige /api/ a la API (API_UPSTREAM), igual que el proxy de Vite en desarrollo.

# Etapa 1: compila.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json ./
COPY public ./public
COPY src ./src
RUN npm run build

# Etapa 2: solo los archivos estáticos y nginx.
FROM nginx:1.27-alpine
ENV API_UPSTREAM=http://host.docker.internal:3000
ENV RRHH_UPSTREAM=http://host.docker.internal:3002
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1