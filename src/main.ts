import {
  CART_EVENTS,
  CHECKOUT_EVENTS,
  createCartStore,
  type MountFn,
} from "@mfe-store/contracts";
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

// 4. rotas: cada view é montada uma vez (no primeiro acesso) e depois só alterna `hidden`
type Route = "/" | "/checkout";

const views: Record<Route, { el: HTMLElement; mount: () => void; mounted: boolean }> = {
  "/": {
    el: document.getElementById("home-view")!,
    mounted: false,
    mount: () => {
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
    },
  },
  "/checkout": {
    el: document.getElementById("checkout-root")!,
    mounted: false,
    mount: () => {
      load(
        "Checkout",
        () => import("mfe_store_checkout_react/mount"),
        document.getElementById("checkout-root")!,
      );
    },
  },
};

function currentRoute(): Route {
  return location.pathname in views ? (location.pathname as Route) : "/";
}

function render() {
  const route = currentRoute();
  for (const [path, view] of Object.entries(views)) {
    view.el.hidden = path !== route;
  }
  const view = views[route];
  if (!view.mounted) {
    view.mounted = true;
    view.mount();
  }
}

function navigate(path: Route) {
  if (location.pathname !== path) history.pushState(null, "", path);
  render();
  window.scrollTo(0, 0);
}

window.addEventListener("popstate", render);

document.getElementById("home-link")!.addEventListener("click", (e) => {
  e.preventDefault();
  navigate("/");
});

// 5. o carrinho pede checkout -> vai para /checkout
window.addEventListener(CART_EVENTS.checkoutRequested, (e) => {
  const { detail } = e as CustomEvent<{ items: unknown[]; total: number }>;
  console.log("[shell] checkout solicitado", detail);
  navigate("/checkout");
});

// 6. o checkout foi fechado ("Voltar") -> volta para a loja
window.addEventListener(CHECKOUT_EVENTS.checkoutClosed, () => navigate("/"));

render();
