# Frontend container for the local stack (RISK-37). Staging serves the same build from S3 +
# CloudFront (DESIGN.md §19), so this image is not deployed.

FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# VITE_ values are compiled into the JavaScript and ship to the browser: never pass a secret.
# Empty Cognito settings give the demo sign-in; mocks only run in `npm run dev`.
ARG VITE_COGNITO_AUTHORITY=""
ARG VITE_COGNITO_CLIENT_ID=""
ARG VITE_COGNITO_DOMAIN=""
ARG VITE_DEMO_MERCHANT_KEY=""
ENV VITE_USE_MOCKS=false \
    VITE_COGNITO_AUTHORITY=$VITE_COGNITO_AUTHORITY \
    VITE_COGNITO_CLIENT_ID=$VITE_COGNITO_CLIENT_ID \
    VITE_COGNITO_DOMAIN=$VITE_COGNITO_DOMAIN \
    VITE_DEMO_MERCHANT_KEY=$VITE_DEMO_MERCHANT_KEY
RUN npm run build

FROM nginx:1.30.7-alpine AS runtime
# The image's entrypoint renders /etc/nginx/templates/*.template with envsubst, replacing only
# variables that are set in the environment, so nginx's own $uri and $host stay untouched.
ENV NGINX_RESOLVER=127.0.0.11 \
    RISK_UPSTREAM=risk-engine:8081 \
    GATEWAY_UPSTREAM=payment-gateway:8080 \
    LLM_UPSTREAM=llm-insights:8001
COPY nginx/nginx.conf /etc/nginx/nginx.conf
COPY nginx/proxy-headers.conf /etc/nginx/proxy-headers.conf
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
RUN apk upgrade --no-cache \
    && rm -f /etc/nginx/conf.d/default.conf \
    && mkdir -p /tmp/nginx \
    && chown -R nginx:nginx /tmp/nginx /etc/nginx/conf.d
USER nginx
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8080/internal-health >/dev/null || exit 1
