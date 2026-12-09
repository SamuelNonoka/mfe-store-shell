# mfe-store-shell

Aplicação **shell** (host) da **mfe-loja**, uma loja de estudo construída com microfrontends.

Esta aplicação é **responsável pelo shell da aplicação**: ela é a página que o usuário abre e que monta todo o resto. Cuida de:

- **layout** base (header com o logo e o contador de itens do carrinho);
- **roteamento** entre as páginas (`/` e `/checkout`);
- criação da **store compartilhada** do carrinho, entregue a todos os microfrontends;
- **carregamento dos microfrontends** (remotes) via Module Federation, com isolamento de falhas;
- **orquestração** entre os microfrontends por meio de eventos.

O shell não tem regra de negócio de catálogo, carrinho ou checkout: essas telas pertencem aos remotes.

**Stack:** Vite · TypeScript (sem framework) · Tailwind CSS 4 · [`@module-federation/vite`](https://github.com/module-federation/vite)

## Produção

| Aplicação | Papel | URL |
| --- | --- | --- |
| **mfe-store-shell** | Shell (host) | https://mfe-store-shell.vercel.app/ |
| mfe-catalog (Vue) | Remote: catálogo de produtos | https://mfe-store-catalog-vue.vercel.app/ |
| mfe-cart (React) | Remote: carrinho | https://mfe-store-cart-react.vercel.app/ |
| mfe-checkout (React) | Remote: checkout | https://mfe-store-checkout-react.vercel.app/ |

Cada remote publica seu `remoteEntry.js` na raiz da própria URL (ex.: `https://mfe-store-cart-react.vercel.app/remoteEntry.js`).

## Arquitetura

```mermaid
flowchart LR
  subgraph Navegador
    Shell["mfe-store-shell<br/>(host)"]
    Store[("CartStore<br/>única")]
    Catalog["mfe-catalog<br/>(Vue)"]
    Cart["mfe-cart<br/>(React)"]
    Checkout["mfe-checkout<br/>(React)"]
  end
  Contracts["@mfe-store/contracts<br/>(tipos, eventos, store)"]

  Shell -- cria --> Store
  Shell -- "mount(el, { store })" --> Catalog
  Shell -- "mount(el, { store })" --> Cart
  Shell -- "mount(el, { store })" --> Checkout
  Catalog & Cart & Checkout -. lê/altera .-> Store
  Cart -. "cart:checkout-requested:v1" .-> Shell
  Checkout -. "checkout:checkoutClosed:v1" .-> Shell
  Contracts --- Shell & Catalog & Cart & Checkout
```

Repositórios do projeto (esperados lado a lado na mesma pasta):

```
mfe-store/
├── mfe-store-shell            ← este repositório
├── mfe-store-catolog-vue      ← remote do catálogo
├── mfe-store-cart-react       ← remote do carrinho
├── mfe-store-checkout-react   ← remote do checkout
└── mfe-store-contracts        ← contratos compartilhados
```

## Como funciona

Os arquivos principais são [src/main.ts](src/main.ts), [vite.config.ts](vite.config.ts) e [index.html](index.html).

### 1. Remotes declarados no build

Em [vite.config.ts](vite.config.ts), o plugin de Module Federation registra os três remotes. As URLs vêm de variáveis de ambiente e são **resolvidas no momento do build** (são as URLs que o *navegador* acessa):

```ts
mfe_store_catalog_vue:    `${MFE_STORE_CATOLOG_VUE_URL}/remoteEntry.js`
mfe_store_cart_react:     `${MFE_STORE_CART_REACT_URL}/remoteEntry.js`
mfe_store_checkout_react: `${MFE_STORE_CHECKOUT_REACT_URL}/remoteEntry.js`
```

Cada remote expõe um módulo `./mount`. Os tipos desses módulos ficam em [src/remotes.d.ts](src/remotes.d.ts).

### 2. Uma única store para a página

O shell cria **uma** instância de `CartStore` com `createCartStore()` (do pacote de contratos) e a entrega a cada remote ao montá-lo. Assim, catálogo, carrinho e checkout compartilham o mesmo estado, mesmo sendo escritos em frameworks diferentes.

O próprio shell também assina a store para atualizar o contador do header:

```ts
store.subscribe(() => {
  const n = store.get().items.reduce((sum, i) => sum + i.qty, 0);
  count.textContent = `${n} ${n === 1 ? "item" : "itens"}`;
});
```

### 3. Carregamento isolado de cada remote

A função `load()` importa o remote, procura a função `mount` (em `mod.mount` ou `mod.default.mount`) e a chama com `mount(el, { store })`. Se o remote estiver fora do ar ou não respeitar o contrato, o erro é capturado e só aquele pedaço da tela mostra `"<Nome> indisponível no momento."`: o resto da loja continua funcionando.

### 4. Roteamento

O roteamento usa a History API, sem biblioteca:

| Rota | Conteúdo |
| --- | --- |
| `/` | catálogo (`#vue-root`) + carrinho (`#react-root`) |
| `/checkout` | checkout (`#checkout-root`) |

Cada view é montada **uma única vez**, no primeiro acesso (lazy). Depois disso o shell só alterna o atributo `hidden`, preservando o estado interno dos remotes. Rotas desconhecidas caem em `/`; o botão voltar do navegador funciona via `popstate`.

### 5. Navegação por eventos

Os remotes não conhecem as rotas do shell. Eles apenas emitem eventos, e o shell decide o que fazer:

- `cart:checkout-requested:v1` (carrinho pediu para finalizar a compra) → navega para `/checkout`;
- `checkout:checkoutClosed:v1` (usuário clicou em "Voltar" no checkout) → navega para `/`.

## Contratos (eventos e schemas)

Toda a comunicação entre shell e remotes é definida no pacote **`@mfe-store/contracts`**, instalado direto do GitHub com versão fixada por tag:

```json
"@mfe-store/contracts": "github:SamuelNonoka/mfe-store-contracts#v1.2.0"
```

O pacote é a fonte única da verdade: shell e remotes importam dele os tipos, os nomes dos eventos e a implementação da store. Nenhum lado deve duplicar essas definições.

### Schemas (tipos)

```ts
// produto exibido no catálogo
type Product = {
  id: string;
  name: string;
  price: number;
};

// item do carrinho = produto + quantidade
type CartItem = Product & { qty: number };

// estado do carrinho
type CartState = { items: CartItem[] };

// store compartilhada
interface ICartStore {
  get(): CartState;                               // estado atual (imutável)
  subscribe(listener: () => void): () => void;    // retorna a função de unsubscribe
  add(product: Product): void;                    // adiciona ou incrementa qty
  remove(id: string): void;                       // remove o item
  clear(): void;                                  // esvazia o carrinho
}
```

### Contrato de montagem

Todo remote deve expor, no módulo `./mount`, uma função com esta assinatura:

```ts
type MountProps = { store: ICartStore };
type MountFn = (el: HTMLElement, props: MountProps) => () => void; // retorna unmount
```

- `el`: elemento do shell onde o remote deve se renderizar;
- `props.store`: a store única criada pelo shell;
- retorno: função que desmonta o remote e libera recursos.

### Eventos

Os eventos são `CustomEvent` disparados em `window`. Os nomes seguem o padrão **`dominio:evento:vN`** e devem ser usados sempre pelas constantes exportadas (`CART_EVENTS`, `CHECKOUT_EVENTS`), nunca como string solta.

| Constante | Nome | Emitido por | Payload (`detail`) | Consumido por |
| --- | --- | --- | --- | --- |
| `CART_EVENTS.itemAdded` | `cart:item-added:v1` | `CartStore.add()` | `Product` | qualquer interessado (ex.: notificações) |
| `CART_EVENTS.checkoutRequested` | `cart:checkout-requested:v1` | mfe-cart | `{ items: CartItem[]; total: number }` | shell → navega para `/checkout` |
| `CHECKOUT_EVENTS.checkoutClosed` | `checkout:checkoutClosed:v1` | mfe-checkout | — | shell → navega para `/` |

Exemplo de emissão e escuta:

```ts
import { CART_EVENTS } from "@mfe-store/contracts";

// remote emite
window.dispatchEvent(
  new CustomEvent(CART_EVENTS.checkoutRequested, { detail: { items, total } }),
);

// shell escuta
window.addEventListener(CART_EVENTS.checkoutRequested, (e) => { /* ... */ });
```

### Evoluindo os contratos

- **Mudança compatível** (ex.: novo campo opcional, novo evento): publique uma nova tag do `mfe-store-contracts` e atualize a versão no `package.json` de quem precisa.
- **Mudança incompatível** (ex.: payload diferente): crie uma **nova versão do evento** (`...:v2`) mantendo a `v1` enquanto algum remote ainda depender dela. Assim shell e remotes podem ser publicados de forma independente.
- Ao alterar a assinatura de `mount`, atualize também [src/remotes.d.ts](src/remotes.d.ts).

## Instalação

### Pré-requisitos

- Node.js 22+ e npm
- Git (o pacote `@mfe-store/contracts` é instalado a partir do GitHub)
- Docker e Docker Compose (opcional, para subir tudo de uma vez)

### Passo a passo (desenvolvimento local)

1. Clone este repositório e os remotes na mesma pasta (veja a estrutura em [Arquitetura](#arquitetura)).
2. Instale as dependências:
   ```bash
   npm install
   ```
3. Crie o arquivo de ambiente a partir do exemplo:
   ```bash
   cp .env.example .env
   ```
4. Suba os remotes, cada um no seu repositório, nas portas configuradas no `.env`:
   - catálogo → http://localhost:3001
   - carrinho → http://localhost:3002
   - checkout → http://localhost:3003

   Para desenvolver só o shell, também é possível apontar as variáveis para as URLs de produção (veja [Produção](#produção)).
5. Inicie o shell:
   ```bash
   npm run dev
   ```
6. Acesse http://localhost:3000.

### Com Docker Compose

Com os repositórios lado a lado, um único comando constrói e sobe o shell e os três remotes:

```bash
docker compose up --build
```

| Serviço | URL |
| --- | --- |
| shell | http://localhost:3000 |
| catalog-vue | http://localhost:3001 |
| cart-react | http://localhost:3002 |
| checkout-react | http://localhost:3003 |

A imagem do shell é construída em duas etapas: build com `node:22` (que já inclui o git) e servida pelo `nginx`, com fallback de rotas para `index.html` ([nginx.conf](nginx.conf)).

## Uso

### Scripts

| Comando | Descrição |
| --- | --- |
| `npm run dev` | servidor de desenvolvimento em http://localhost:3000 |
| `npm run build` | checagem de tipos (`tsc`) e build de produção em `dist/` |
| `npm run preview` | serve localmente o build de `dist/` |

### Variáveis de ambiente

| Variável | Descrição | Padrão local |
| --- | --- | --- |
| `MFE_STORE_CATOLOG_VUE_URL` | URL base do remote de catálogo | `http://localhost:3001` |
| `MFE_STORE_CART_REACT_URL` | URL base do remote de carrinho | `http://localhost:3002` |
| `MFE_STORE_CHECKOUT_REACT_URL` | URL base do remote de checkout | `http://localhost:3003` |

> As URLs são embutidas no bundle durante o build. Ao alterá-las, é preciso gerar um novo build.

## Deploy (Vercel)

O shell está publicado em https://mfe-store-shell.vercel.app/.

1. No projeto da Vercel, defina as variáveis de ambiente apontando para os remotes em produção:
   ```
   MFE_STORE_CATOLOG_VUE_URL=https://mfe-store-catalog-vue.vercel.app
   MFE_STORE_CART_REACT_URL=https://mfe-store-cart-react.vercel.app
   MFE_STORE_CHECKOUT_REACT_URL=https://mfe-store-checkout-react.vercel.app
   ```
2. Faça o deploy (build: `npm run build`, saída: `dist`).

O [vercel.json](vercel.json) define o header `Access-Control-Allow-Origin` para o domínio do shell e `Cache-Control: no-cache` para `remoteEntry.js` e `mf-manifest.json`, garantindo que novas versões sejam carregadas sem cache antigo.

## Adicionando um novo remote

1. No novo microfrontend, exponha um módulo `./mount` que implemente `MountFn` de `@mfe-store/contracts`.
2. Adicione o remote em [vite.config.ts](vite.config.ts) e a variável de URL correspondente em `.env.example`, no `Dockerfile` e no `docker-compose.yml`.
3. Declare o módulo em [src/remotes.d.ts](src/remotes.d.ts).
4. Crie o container no [index.html](index.html) e monte o remote com `load()` em [src/main.ts](src/main.ts), dentro da view/rota desejada.
5. Se houver comunicação nova, defina os eventos e tipos no `mfe-store-contracts`, nunca diretamente no shell.
