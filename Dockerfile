# ---- build ----
# node:22 (não alpine) porque inclui git, necessário para instalar @mfe-store/contracts do GitHub
FROM node:22 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
# URLs dos remotes como o NAVEGADOR as enxerga (resolvidas no build)
ARG MFE_STORE_CATOLOG_VUE_URL=http://localhost:3001
ARG MFE_STORE_CART_REACT_URL=http://localhost:3002
ARG MFE_STORE_CHECKOUT_REACT_URL=http://localhost:3003
ENV MFE_STORE_CATOLOG_VUE_URL=$MFE_STORE_CATOLOG_VUE_URL \
    MFE_STORE_CART_REACT_URL=$MFE_STORE_CART_REACT_URL \
    MFE_STORE_CHECKOUT_REACT_URL=$MFE_STORE_CHECKOUT_REACT_URL
RUN npm run build

# ---- serve ----
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
