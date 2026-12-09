import { defineConfig, loadEnv } from "vite";
import { federation } from "@module-federation/vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const mfeStoreCatalogVueUrl = env.MFE_STORE_CATOLOG_VUE_URL;
  const mfeStoreCartReactUrl = env.MFE_STORE_CART_REACT_URL;
  const mfeStoreCheckoutReactUrl = env.MFE_STORE_CHECKOUT_REACT_URL;

  return {
    server: { port: 3000 },
    plugins: [
      tailwindcss(),
      federation({
        name: "shell",
        dts: false, // tipos dos remotes vêm de src/remotes.d.ts + @mfe-store/contracts
        remotes: {
          mfe_store_catalog_vue: {
            type: "module",
            name: "mfe_store_catalog_vue",
            entry: `${mfeStoreCatalogVueUrl}/remoteEntry.js`,
          },
          mfe_store_cart_react: {
            type: "module",
            name: "mfe_store_cart_react",
            entry: `${mfeStoreCartReactUrl}/remoteEntry.js`,
          },
          mfe_store_checkout_react: {
            type: "module",
            name: "mfe_store_checkout_react",
            entry: `${mfeStoreCheckoutReactUrl}/remoteEntry.js`,
          },
        },
      }),
    ],
    build: { target: "chrome89" },
  };
});
