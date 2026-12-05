import {
  createCartStore,
  CART_EVENTS,
  type MountFn,
} from "@mfe-store/contracts";

// 1. uma única store para toda a página
const store = createCartStore();

// 2. o próprio shell também consome a store
const count = document.getElementById("count")!;
store.subscribe(() => {
  count.textContent = String(store.get().items.reduce((n, i) => n + i.qty, 0));
});

// 3. eventos para notificações pontuais
window.addEventListener(CART_EVENTS.itemAdded, (e) => {
  console.log("[shell] item adicionado", (e as CustomEvent).detail);
});

// 4. carrega cada remote isolado, com fallback se falhar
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
