/* ============================================================================
   dataService.js
   ----------------------------------------------------------------------------
   Camada única de acesso a dados do sistema Vitrine.

   IMPORTANTE (leia antes de integrar um backend real):
   Todo o sistema fala com os dados SOMENTE através do objeto `DataService`
   exportado no fim deste arquivo. Nenhum outro módulo lê/escreve no
   localStorage diretamente. Isso significa que, no futuro, para plugar uma
   API REST de verdade basta reescrever os métodos abaixo para usar `fetch()`
   em vez de localStorage — o resto do sistema (telas, carrinho, painel
   admin) não precisa mudar UMA linha, pois todos os métodos já retornam
   Promises, exatamente como uma chamada de API faria.

   Pontos de extensão já deixados preparados (procure por "TODO INTEGRAÇÃO"):
   - Banco de dados / API REST
   - PIX automático (webhook de confirmação de pagamento)
   - Envio de WhatsApp / E-mail transacional
   - Emissão de nota fiscal
   - Controle de estoque
   ============================================================================ */

(function (global) {
  'use strict';

  // --------------------------------------------------------------------------
  // Chaves de armazenamento (namespace único para não colidir com outros apps)
  // --------------------------------------------------------------------------
  const STORAGE_KEYS = {
    USERS: 'vitrine_users',
    PRODUCTS: 'vitrine_products',
    ORDERS: 'vitrine_orders',
    SESSION: 'vitrine_session',
    ORDER_SEQUENCE: 'vitrine_order_seq',
    CART_PREFIX: 'vitrine_cart_'
  };

  // Credenciais fixas do administrador (login de teste pedido no briefing).
  // TODO INTEGRAÇÃO: substituir por autenticação real no backend (JWT/sessão).
  const ADMIN_ACCOUNT = {
    id: 'admin-001',
    role: 'admin',
    name: 'Administrador',
    email: 'administrador@gmail.com',
    password: '123'
  };

  // --------------------------------------------------------------------------
  // Helpers genéricos de storage (baixo nível)
  // --------------------------------------------------------------------------
  function readJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (err) {
      console.error('[dataService] Erro lendo chave', key, err);
      return fallback;
    }
  }

  function writeJSON(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }

  // Simula latência/assincronia de uma API real, para que o restante do
  // código já esteja pronto para operações de rede (Promise-based).
  function resolveAsync(value) {
    return new Promise((resolve) => setTimeout(() => resolve(value), 60));
  }

  function rejectAsync(message) {
    return new Promise((_, reject) => setTimeout(() => reject(new Error(message)), 60));
  }

  function generateId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  // --------------------------------------------------------------------------
  // Seed inicial de produtos (catálogo de demonstração)
  // --------------------------------------------------------------------------
  function seedProductsIfEmpty() {
    const existing = readJSON(STORAGE_KEYS.PRODUCTS, null);
    if (existing && existing.length) return;

    const seed = [
      {
        id: generateId('prod'),
        name: 'Fone Bluetooth AirSound Pro',
        description: 'Fone sem fio com cancelamento de ruído e 30h de bateria.',
        price: 249.9,
        category: 'Eletrônicos',
        icon: '🎧',
        color: '#2A3B8F',
        stock: 24,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Smartwatch Vertix S2',
        description: 'Relógio inteligente com monitor cardíaco e GPS integrado.',
        price: 599.0,
        category: 'Eletrônicos',
        icon: '⌚',
        color: '#1F2B6B',
        stock: 15,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Mochila Urban Tech',
        description: 'Mochila resistente à água com compartimento para notebook.',
        price: 189.9,
        category: 'Acessórios',
        icon: '🎒',
        color: '#FF8A3D',
        stock: 40,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Camiseta Essential Fit',
        description: '100% algodão premium, corte moderno, várias cores.',
        price: 79.9,
        category: 'Roupas',
        icon: '👕',
        color: '#1FA97D',
        stock: 60,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Tênis Runner Flex',
        description: 'Leve, respirável e ideal para o dia a dia ou corrida leve.',
        price: 329.9,
        category: 'Calçados',
        icon: '👟',
        color: '#E14B4B',
        stock: 18,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Cafeteira Elétrica Aroma',
        description: 'Prepara até 12 xícaras, desligamento automático.',
        price: 219.9,
        category: 'Casa',
        icon: '☕',
        color: '#8A4B2A',
        stock: 22,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Luminária LED de Mesa',
        description: 'Três temperaturas de luz e controle touch de intensidade.',
        price: 99.9,
        category: 'Casa',
        icon: '💡',
        color: '#E8A400',
        stock: 35,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Óculos de Sol Horizon',
        description: 'Proteção UV400 com armação leve em acetato.',
        price: 149.9,
        category: 'Acessórios',
        icon: '🕶️',
        color: '#2A3B8F',
        stock: 28,
        active: true
      }
    ];

    writeJSON(STORAGE_KEYS.PRODUCTS, seed);
  }

  function nextOrderNumber() {
    const current = readJSON(STORAGE_KEYS.ORDER_SEQUENCE, 0) + 1;
    writeJSON(STORAGE_KEYS.ORDER_SEQUENCE, current);
    return String(current).padStart(6, '0');
  }

  seedProductsIfEmpty();

  // ============================================================================
  // REPOSITÓRIO: Autenticação / Usuários
  // ============================================================================
  const AuthRepository = {
    /**
     * Efetua login. Verifica primeiro a conta fixa de administrador e depois
     * a lista de clientes cadastrados.
     * TODO INTEGRAÇÃO: trocar por POST /api/auth/login
     */
    login(email, password) {
      const normalizedEmail = String(email).trim().toLowerCase();

      if (
        normalizedEmail === ADMIN_ACCOUNT.email &&
        password === ADMIN_ACCOUNT.password
      ) {
        return resolveAsync({
          id: ADMIN_ACCOUNT.id,
          role: 'admin',
          name: ADMIN_ACCOUNT.name,
          email: ADMIN_ACCOUNT.email
        });
      }

      const users = readJSON(STORAGE_KEYS.USERS, []);
      const user = users.find((u) => u.email.toLowerCase() === normalizedEmail);

      if (!user || user.password !== password) {
        return rejectAsync('E-mail ou senha inválidos.');
      }

      const { password: _pw, ...safeUser } = user;
      return resolveAsync({ ...safeUser, role: 'client' });
    },

    /**
     * Cadastra um novo cliente.
     * TODO INTEGRAÇÃO: trocar por POST /api/auth/register
     */
    register(data) {
      const users = readJSON(STORAGE_KEYS.USERS, []);
      const normalizedEmail = String(data.email).trim().toLowerCase();

      if (normalizedEmail === ADMIN_ACCOUNT.email) {
        return rejectAsync('Este e-mail não pode ser utilizado.');
      }
      if (users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
        return rejectAsync('Já existe uma conta com este e-mail.');
      }

      const newUser = {
        id: generateId('user'),
        name: data.name.trim(),
        cpf: data.cpf ? data.cpf.trim() : '',
        phone: data.phone.trim(),
        email: normalizedEmail,
        password: data.password, // Demo apenas: nunca guarde senha em texto puro em produção.
        address: data.address.trim(),
        city: data.city.trim(),
        state: data.state.trim(),
        zip: data.zip.trim(),
        createdAt: new Date().toISOString()
      };

      users.push(newUser);
      writeJSON(STORAGE_KEYS.USERS, users);

      const { password: _pw, ...safeUser } = newUser;
      return resolveAsync({ ...safeUser, role: 'client' });
    },

    // Sessão persistida localmente ("permanecer autenticado").
    saveSession(sessionUser) {
      writeJSON(STORAGE_KEYS.SESSION, sessionUser);
      return resolveAsync(sessionUser);
    },

    getSession() {
      return readJSON(STORAGE_KEYS.SESSION, null);
    },

    clearSession() {
      localStorage.removeItem(STORAGE_KEYS.SESSION);
      return resolveAsync(true);
    }
  };

  // ============================================================================
  // REPOSITÓRIO: Produtos
  // ============================================================================
  const ProductRepository = {
    getAll() {
      return resolveAsync(readJSON(STORAGE_KEYS.PRODUCTS, []));
    },

    getById(id) {
      const product = readJSON(STORAGE_KEYS.PRODUCTS, []).find((p) => p.id === id);
      return product ? resolveAsync(product) : rejectAsync('Produto não encontrado.');
    },

    // TODO INTEGRAÇÃO: quando houver controle de estoque real, validar e
    // decrementar quantidade aqui a cada pedido pago.
    create(product) {
      const products = readJSON(STORAGE_KEYS.PRODUCTS, []);
      const newProduct = { id: generateId('prod'), active: true, ...product };
      products.push(newProduct);
      writeJSON(STORAGE_KEYS.PRODUCTS, products);
      return resolveAsync(newProduct);
    },

    update(id, changes) {
      const products = readJSON(STORAGE_KEYS.PRODUCTS, []);
      const idx = products.findIndex((p) => p.id === id);
      if (idx === -1) return rejectAsync('Produto não encontrado.');
      products[idx] = { ...products[idx], ...changes };
      writeJSON(STORAGE_KEYS.PRODUCTS, products);
      return resolveAsync(products[idx]);
    },

    remove(id) {
      const products = readJSON(STORAGE_KEYS.PRODUCTS, []).filter((p) => p.id !== id);
      writeJSON(STORAGE_KEYS.PRODUCTS, products);
      return resolveAsync(true);
    }
  };

  // ============================================================================
  // REPOSITÓRIO: Carrinho (por usuário)
  // ============================================================================
  const CartRepository = {
    _key(userId) {
      return STORAGE_KEYS.CART_PREFIX + userId;
    },

    get(userId) {
      return readJSON(this._key(userId), []);
    },

    save(userId, items) {
      writeJSON(this._key(userId), items);
      return items;
    },

    clear(userId) {
      writeJSON(this._key(userId), []);
    }
  };

  // ============================================================================
  // REPOSITÓRIO: Pedidos
  // ============================================================================
  const ORDER_STATUS_FLOW = [
    'Aguardando Pagamento',
    'Aguardando Confirmação',
    'Pago',
    'Em Produção',
    'Enviado',
    'Finalizado'
  ];
  const ORDER_STATUS_CANCELLED = 'Cancelado';

  const OrderRepository = {
    STATUS_FLOW: ORDER_STATUS_FLOW,
    STATUS_CANCELLED: ORDER_STATUS_CANCELLED,

    /**
     * Cria um novo pedido a partir do carrinho do cliente.
     * TODO INTEGRAÇÃO: trocar por POST /api/orders e, futuramente, gerar o
     * payload PIX via API do banco/PSP (hoje é um código estático simulado).
     */
    create({ userId, customerName, items, total }) {
      const orders = readJSON(STORAGE_KEYS.ORDERS, []);
      const now = new Date();

      const order = {
        id: generateId('order'),
        number: nextOrderNumber(),
        userId,
        customerName,
        items, // [{ productId, name, price, qty }]
        total,
        date: now.toLocaleDateString('pt-BR'),
        time: now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        createdAt: now.toISOString(),
        status: 'Aguardando Pagamento',
        // Código PIX simulado (copia-e-cola fictício) só para fins de demonstração visual.
        pixPayload: `00020126580014BR.GOV.BCB.PIX0136${generateId('pix')}5204000053039865406${total.toFixed(2)}5802BR5913VITRINE STORE6009SAO PAULO62070503***6304ABCD`,
        statusHistory: [{ status: 'Aguardando Pagamento', at: now.toISOString() }],
        seenByAdmin: false // usado para destacar/notificar pedidos novos no painel
      };

      orders.unshift(order);
      writeJSON(STORAGE_KEYS.ORDERS, orders);
      return resolveAsync(order);
    },

    getAll() {
      return resolveAsync(readJSON(STORAGE_KEYS.ORDERS, []));
    },

    getByUser(userId) {
      const orders = readJSON(STORAGE_KEYS.ORDERS, []).filter((o) => o.userId === userId);
      return resolveAsync(orders);
    },

    getById(id) {
      const order = readJSON(STORAGE_KEYS.ORDERS, []).find((o) => o.id === id);
      return order ? resolveAsync(order) : rejectAsync('Pedido não encontrado.');
    },

    // Cliente confirma que efetuou o pagamento PIX.
    markPaymentReported(id) {
      return this.updateStatus(id, 'Aguardando Confirmação');
    },

    /**
     * Atualiza o status do pedido (usado pelo admin, e também pelo cliente
     * ao confirmar pagamento). Guarda histórico para futura auditoria/nota fiscal.
     * TODO INTEGRAÇÃO: trocar por PATCH /api/orders/:id/status
     */
    updateStatus(id, newStatus) {
      const orders = readJSON(STORAGE_KEYS.ORDERS, []);
      const idx = orders.findIndex((o) => o.id === id);
      if (idx === -1) return rejectAsync('Pedido não encontrado.');

      orders[idx].status = newStatus;
      orders[idx].statusHistory.push({ status: newStatus, at: new Date().toISOString() });
      writeJSON(STORAGE_KEYS.ORDERS, orders);

      // TODO INTEGRAÇÃO: disparar WhatsApp/E-mail de atualização de status aqui.
      // TODO INTEGRAÇÃO: se newStatus === 'Pago', acionar emissão de nota fiscal
      // e baixa de estoque.
      return resolveAsync(orders[idx]);
    },

    markSeenByAdmin(id) {
      const orders = readJSON(STORAGE_KEYS.ORDERS, []);
      const idx = orders.findIndex((o) => o.id === id);
      if (idx === -1) return rejectAsync('Pedido não encontrado.');
      orders[idx].seenByAdmin = true;
      writeJSON(STORAGE_KEYS.ORDERS, orders);
      return resolveAsync(orders[idx]);
    }
  };

  // ============================================================================
  // REPOSITÓRIO: Clientes (visão administrativa agregada)
  // ============================================================================
  const CustomerRepository = {
    getAll() {
      const users = readJSON(STORAGE_KEYS.USERS, []);
      const orders = readJSON(STORAGE_KEYS.ORDERS, []);

      const withStats = users.map((u) => {
        const userOrders = orders.filter((o) => o.userId === u.id);
        const totalSpent = userOrders
          .filter((o) => o.status !== ORDER_STATUS_CANCELLED)
          .reduce((sum, o) => sum + o.total, 0);
        return {
          id: u.id,
          name: u.name,
          phone: u.phone,
          email: u.email,
          city: u.city,
          state: u.state,
          totalOrders: userOrders.length,
          totalSpent
        };
      });

      return resolveAsync(withStats);
    }
  };

  // --------------------------------------------------------------------------
  // Exposição pública (namespace global único, sem poluir o escopo geral)
  // --------------------------------------------------------------------------
  global.DataService = {
    Auth: AuthRepository,
    Products: ProductRepository,
    Cart: CartRepository,
    Orders: OrderRepository,
    Customers: CustomerRepository,
    KEYS: STORAGE_KEYS
  };
})(window);
