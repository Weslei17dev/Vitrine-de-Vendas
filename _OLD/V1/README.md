# Vitrine — Sistema Web de Pedidos com Login e Painel Administrativo

Sistema completo de loja virtual construído em **HTML, CSS e JavaScript puro**
(sem frameworks), com login de cliente/administrador, catálogo de produtos,
carrinho, checkout com QR Code PIX simulado, área do cliente com status em
tempo real e painel administrativo completo.

## Como rodar

Como o projeto usa `fetch`/módulos apenas via `<script>` comuns (sem ES
Modules), ele funciona mesmo abrindo o `index.html` diretamente no navegador
(duplo clique). Ainda assim, para melhor compatibilidade (alguns navegadores
restringem `localStorage` em `file://`), o ideal é servir por um servidor
estático simples:

```bash
# Python
python3 -m http.server 8080

# Node
npx serve .
```

Depois acesse `http://localhost:8080`.

## Login de teste

| Perfil        | E-mail                     | Senha |
|---------------|-----------------------------|-------|
| Administrador | administrador@gmail.com     | 123   |
| Cliente       | crie uma conta na tela de cadastro |

## Estrutura do projeto

```
vitrine/
├── index.html              # Marcação de todas as telas e modais (SPA)
├── css/
│   └── style.css           # Todo o design system (tokens, componentes, responsivo)
└── js/
    ├── dataService.js      # Camada única de acesso a dados (hoje: localStorage)
    ├── utils.js             # Helpers: formatação, toasts, modais, som, máscaras
    ├── auth.js               # Login, cadastro e sessão
    ├── products.js          # Catálogo, filtro por categoria, busca
    ├── cart.js                # Carrinho: adicionar/alterar/remover/limpar
    ├── orders.js             # Checkout, QR Code PIX, detalhe/timeline do pedido
    ├── customerArea.js    # Histórico de pedidos do cliente (tempo real)
    ├── adminPanel.js       # Dashboard, clientes, pedidos, produtos, notificações
    └── app.js                 # Estado global + roteador entre telas + boot
```

Cada módulo se comunica **somente** através de namespaces globais bem
definidos (`window.DataService`, `window.Utils`, `window.App`,
`window.CartModule`, etc.) — nenhum módulo acessa `localStorage` diretamente,
exceto `dataService.js`.

## Preparado para o futuro

Todo o sistema fala com os dados através de `js/dataService.js`. Isso foi
proposital: para integrar um backend de verdade, essa é a **única** camada
que precisa mudar.

- **Banco de dados / API REST**: reescreva os métodos de `AuthRepository`,
  `ProductRepository`, `OrderRepository` e `CustomerRepository` para usar
  `fetch()` em vez de `localStorage`. Como todos já retornam `Promise`,
  nenhum outro arquivo do projeto precisa ser alterado.
- **PIX automático**: o campo `order.pixPayload` (em `OrderRepository.create`)
  hoje é gerado localmente; troque pela chamada ao seu PSP/banco e, quando o
  webhook de pagamento confirmar, chame `OrderRepository.updateStatus(id, 'Pago')`.
- **WhatsApp / E-mail**: pontos marcados com `TODO INTEGRAÇÃO` dentro de
  `OrderRepository.updateStatus` indicam onde disparar as notificações.
- **Nota fiscal**: acionar a emissão quando o status mudar para `"Pago"`.
- **Controle de estoque**: o modelo de produto já tem o campo `stock`;
  falta apenas decrementá-lo em `OrderRepository.create` (ou na confirmação
  de pagamento) e bloquear a compra quando chegar a zero.

## Funcionalidades implementadas

- Login com dois perfis (administrador fixo + clientes cadastrados)
- Cadastro de cliente (nome, CPF opcional, telefone, e-mail, senha, endereço, cidade, estado, CEP)
- Sessão persistente ("permanecer autenticado")
- Catálogo com busca e filtro por categoria
- Carrinho com quantidade, remoção, subtotal, total e limpar
- Checkout com revisão de dados + geração de pedido + QR Code PIX + "Já realizei o pagamento"
- Área do cliente com histórico, resumo e status atualizado automaticamente (polling)
- Painel administrativo: dashboard, clientes, pedidos (com alteração de status) e produtos (CRUD completo)
- Notificação de novo pedido (toast + destaque visual + som) no painel admin
- Layout responsivo (sidebar administrativa, menus e grades adaptáveis a celular)
