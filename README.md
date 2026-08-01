# Brincar de Desejo — Loja Virtual com Login e Painel Administrativo

Sistema completo de loja virtual (sexshop) construído em **HTML, CSS e
JavaScript puro** (sem frameworks), com catálogo público (sem necessidade de
login para navegar), carrinho, checkout com QR Code PIX simulado — exigindo
login apenas para finalizar o pedido —, área do cliente com status em tempo
real e painel administrativo completo.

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

## Configurando sua chave Pix (recebimento real)

O checkout já gera um código Pix "Copia e Cola" **real** (padrão do Banco
Central), com QR Code e botão de copiar — o valor de cada pedido cai
direto na sua conta.

Para ativar, edite `js/pixConfig.js`:

```js
window.PixConfig = {
  chave: 'SUA_CHAVE_PIX_AQUI',        // sua chave Pix (aleatória, CPF, CNPJ, e-mail ou telefone)
  nomeBeneficiario: 'BRINCAR DE DESEJO', // como deve aparecer no banco do cliente (máx. 25 caracteres)
  cidadeBeneficiario: 'SAO PAULO'        // cidade da sua conta (máx. 15 caracteres)
};
```

Depois de preencher, faça um pedido de teste de valor baixo (ex: R$ 1,00) e
pague de verdade pelo app do seu banco antes de divulgar a loja.

**Importante:** a confirmação de pagamento continua **manual** — o site não
tem como saber sozinho que o Pix caiu na conta (isso exigiria um servidor
recebendo notificações do banco). Por isso o cliente clica em "Já realizei
o pagamento" e você confirma no painel administrativo (aba Pedidos) depois
de checar o extrato. Se no futuro quiser confirmação 100% automática, será
necessário integrar um gateway de pagamento (Mercado Pago, Efí, Asaas etc.)
com um servidor por trás — o código já está isolado em `js/pixPayload.js`
e `js/dataService.js` (`OrderRepository.create`) exatamente para facilitar
essa troca depois.

## Login de teste

| Perfil        | E-mail                     | Senha |
|---------------|-----------------------------|-------|
| Administrador | administrador@gmail.com     | 123   |
| Cliente       | crie uma conta na tela de cadastro |

## Estrutura do projeto

```
brincar-de-desejo/
├── index.html              # Marcação de todas as telas e modais (SPA)
├── css/
│   └── style.css           # Todo o design system (tokens, componentes, responsivo)
├── img/                     # Artes da marca (logo, banners, quem somos)
└── js/
    ├── pixConfig.js         # Sua chave Pix, nome e cidade do beneficiário
    ├── pixPayload.js        # Gerador do código Pix "Copia e Cola" real (EMV/BR Code)
    ├── dataService.js      # Camada única de acesso a dados (hoje: localStorage)
    ├── utils.js             # Helpers: formatação, toasts, modais, som, máscaras
    ├── auth.js               # Login, cadastro e sessão
    ├── products.js          # Catálogo, filtro por categoria, busca, destaques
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
- **PIX automático**: o código Pix hoje já é real (`js/pixConfig.js` +
  `js/pixPayload.js`), mas a confirmação de pagamento é manual. Para
  confirmação automática, troque a geração do código pela chamada a um
  PSP/gateway (Mercado Pago, Efí, Asaas etc.) e, quando o webhook de
  pagamento confirmar, chame `OrderRepository.updateStatus(id, 'Pago')`.
- **WhatsApp / E-mail**: pontos marcados com `TODO INTEGRAÇÃO` dentro de
  `OrderRepository.updateStatus` indicam onde disparar as notificações.
- **Nota fiscal**: acionar a emissão quando o status mudar para `"Pago"`.
- **Controle de estoque**: o modelo de produto já tem o campo `stock`;
  falta apenas decrementá-lo em `OrderRepository.create` (ou na confirmação
  de pagamento) e bloquear a compra quando chegar a zero.

## Funcionalidades implementadas

- Catálogo público: visitante navega, busca e filtra produtos sem precisar logar
- Login obrigatório apenas para adicionar ao carrinho e finalizar o pedido
- Login com dois perfis (administrador fixo + clientes cadastrados)
- Cadastro de cliente (nome, CPF opcional, telefone, e-mail, senha, endereço, cidade, estado, CEP)
- Sessão persistente ("permanecer autenticado")
- Carrinho com quantidade, remoção, subtotal, total e limpar
- Checkout com revisão de dados + geração de pedido + QR Code PIX real + "Já realizei o pagamento"
- Área do cliente com histórico, resumo e status atualizado automaticamente (polling)
- Painel administrativo: dashboard, clientes, pedidos (com alteração de status) e produtos (CRUD completo, com foto)
- **Aba "Personalizar"**: defina o tema de cores (fundo, cards, cor principal, cor de
  destaque, texto etc.) e edite banner principal, carrossel de banners, oferta relâmpago,
  quem somos, destaque de produto, FAQ e rodapé — tudo sem mexer em código, com upload de
  imagem e mudanças aparecendo na loja assim que ela for exibida de novo
- Notificação de novo pedido (toast + destaque visual + som) no painel admin
- Estrutura de loja completa: barra de contato, faixa de benefícios, banner principal,
  selos de confiança, oferta relâmpago com contador regressivo e rodapé institucional
- Layout responsivo (sidebar administrativa, menus e grades adaptáveis a celular)
