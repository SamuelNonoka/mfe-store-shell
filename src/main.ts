import { createCartStore, type MountFn } from "@mfe-store/contracts";
import "./style.css";

// 1. uma única store para toda a página
const store = createCartStore();

// 2. o próprio shell também consome a store
const count = document.getElementById("count")!;
store.subscribe(() => {
  const n = store.get().items.reduce((sum, i) => sum + i.qty, 0);
  count.textContent = `${n} ${n === 1 ? "item" : "itens"}`;
});

// 3. carrega cada remote isolado, com fallback se falhar
async function load(
  name: string,
  loader: () => Promise<{ mount?: MountFn; default?: { mount?: MountFn } }>,
  el: HTMLElement,
) {
  try {
    // o stub do @module-federation/vite expõe o módulo remoto em `default`
    const mod = await loader();
    const mount = mod.mount ?? mod.default?.mount;
    if (typeof mount !== "function") {
      throw new Error(`${name}: o remote não exporta "mount"`);
    }
    el.textContent = "";
    return mount(el, { store });
  } catch (err) {
    console.error(`[shell] falha ao carregar ${name}`, err);
    el.textContent = `${name} indisponível no momento.`;
  }
}

load(
  "Catálogo",
  () => import("mfe_store_catalog_vue/mount"),
  document.getElementById("vue-root")!,
);
load(
  "Carrinho",
  () => import("mfe_store_cart_react/mount"),
  document.getElementById("react-root")!,
);
