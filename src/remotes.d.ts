// em dev, o @module-federation/vite entrega o módulo remoto em `default`
declare module "mfe_store_catalog_vue/mount" {
  import type { MountFn } from "@mfe-store/contracts";
  export const mount: MountFn;
  const mod: { mount: MountFn };
  export default mod;
}

declare module "mfe_store_cart_react/mount" {
  import type { MountFn } from "@mfe-store/contracts";
  export const mount: MountFn;
  const mod: { mount: MountFn };
  export default mod;
}

declare module "mfe_store_checkout_react/mount" {
  import type { MountFn } from "@mfe-store/contracts";
  export const mount: MountFn;
  const mod: { mount: MountFn };
  export default mod;
}
