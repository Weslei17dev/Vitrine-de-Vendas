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
    CART_PREFIX: 'vitrine_cart_',
    SITE_CONTENT: 'vitrine_site_content'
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
        name: 'Conjunto Renda Sedução',
        description: 'Lingerie em renda delicada com detalhes em fita de cetim.',
        price: 129.9,
        category: 'Lingerie',
        icon: '🎀',
        color: '#C2185B',
        stock: 34,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Camisola Noite de Seda',
        description: 'Toque macio, caimento leve e alças ajustáveis.',
        price: 159.9,
        category: 'Linha Noite',
        icon: '🌙',
        color: '#8E1245',
        stock: 20,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Óleo de Massagem Aromático',
        description: 'Fórmula hidratante com fragrância suave, ideal para casais.',
        price: 49.9,
        category: 'Cosméticos',
        icon: '🌸',
        color: '#FF6F91',
        stock: 55,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Vela de Massagem Relaxante',
        description: 'Derrete em óleo morno para uma massagem sensorial.',
        price: 59.9,
        category: 'Linha Noite',
        icon: '🕯️',
        color: '#D4A537',
        stock: 26,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Kit Higiene Íntima Premium',
        description: 'Sabonete líquido suave e loção hidratante pós-uso.',
        price: 69.9,
        category: 'Higiene',
        icon: '🧴',
        color: '#17915F',
        stock: 40,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Fantasia Enfermeira Sedutora',
        description: 'Look completo com acabamento em renda, tamanho único.',
        price: 139.9,
        category: 'Fantasias',
        icon: '💋',
        color: '#D1435B',
        stock: 18,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Perfume Corporal Afrodisíaco',
        description: 'Fragrância envolvente de longa duração.',
        price: 89.9,
        category: 'Cosméticos',
        icon: '🌺',
        color: '#E64F72',
        stock: 30,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Venda de Cetim para Casais',
        description: 'Tecido macio que bloqueia totalmente a visão, para brincadeiras a dois.',
        price: 34.9,
        category: 'Acessórios',
        icon: '🎭',
        color: '#241220',
        stock: 45,
        active: true
      },
      {
        id: generateId('prod'),
        name: 'Body Rendado Duas Peças',
        description: 'Modelagem que valoriza as curvas, com fechamento em gancho.',
        price: 119.9,
        category: 'Lingerie',
        icon: '💕',
        color: '#C2185B',
        stock: 22,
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

  // --------------------------------------------------------------------------
  // Conteúdo personalizável do site (banners, textos, quem somos, destaque de
  // produto, FAQ e rodapé) — tudo o que o admin edita na aba "Personalizar".
  // --------------------------------------------------------------------------
  const SITE_CONTENT_DEFAULTS = {
    theme: {
      bg: '#150A10',
      surface: '#211019',
      primary: '#FF3D82',
      primaryDark: '#C81760',
      accent: '#FF3B4E',
      accentDark: '#C4172A',
      text: '#F5EBEF',
      textMuted: '#B49AA8',
      dark: '#0B0509'
    },
    hero: {
      eyebrow: 'Bem-vindo(a) à Brincar de Desejo',
      title: 'Desejo, prazer e sedução\nem um só lugar.',
      subtitle:
        'Produtos selecionados com cuidado, entrega discreta e atendimento sem julgamentos. ' +
        'Veja o catálogo à vontade — o login só é pedido na hora de fechar o pedido.',
      ctaText: 'Ver produtos'
    },
    carousel: [
      { image: 'img/promo-dessensibilizante.jpg', alt: 'Dessensibilizante — conforto é prioridade para iniciantes ou amadores' },
      { image: 'img/promo-bdsm.jpg', alt: 'BDSM — fetiches escondidos' },
      { image: 'img/promo-acessorios.jpg', alt: 'Acessórios — fetiches escondidos, quanto mais enfeite melhor' },
      { image: 'img/promo-desconto.jpg', alt: '10% de desconto na primeira compra, cupom 10DE10' }
    ],
    flashSale: {
      tag: 'Oferta Relâmpago',
      title: 'Aproveite antes que acabe!',
      description: 'Selecionamos os itens mais desejados com condições especiais por tempo limitado.'
    },
    about: {
      image: 'img/quem-somos.jpg',
      eyebrow: 'Quem somos',
      title: 'Prazer, autoconhecimento e liberdade — sem tabus.',
      paragraph1:
        'A Brincar de Desejo nasceu para tornar o universo da sexualidade mais leve, acessível e livre ' +
        'de julgamentos. Selecionamos cada produto com cuidado, pensando em conforto, qualidade e ' +
        'segurança para todos os corpos e desejos.',
      paragraph2:
        'Da escolha à entrega, prezamos pela sua privacidade: embalagens sem identificação, atendimento ' +
        'humano e discrição do primeiro clique até a porta de casa.',
      bullets: ['Produtos testados e aprovados', 'Atendimento humano e sem julgamentos', 'Compromisso com a sua privacidade']
    },
    spotlight: {
      image: 'img/promo-dessensibilizante.jpg',
      eyebrow: 'Mais vendido da semana',
      title: 'Dessensibilizante — conforto é prioridade',
      text:
        'Pensado para iniciantes ou amadores, prolonga o prazer com uma fórmula suave que não tira a ' +
        'sensibilidade. Aplicação simples e absorção rápida, para uma experiência mais confortável a dois.',
      buttonText: 'Ver produtos relacionados'
    },
    faq: [
      { q: 'Minha compra é realmente discreta?', a: 'Sim. Todo pedido é enviado em embalagem neutra, sem qualquer identificação da loja ou do conteúdo, tanto na caixa quanto na nota fiscal e no nome do remetente.' },
      { q: 'Preciso criar conta para ver os produtos?', a: 'Não. Você pode navegar por todo o catálogo, buscar e filtrar produtos livremente sem login. A conta só é pedida na hora de finalizar o pedido.' },
      { q: 'Quais formas de pagamento vocês aceitam?', a: 'Trabalhamos com PIX via QR Code, com aprovação em poucos minutos após o pagamento.' },
      { q: 'Em quanto tempo meu pedido chega?', a: 'Após a aprovação do pagamento, o pedido é preparado e enviado rapidamente. Você acompanha cada etapa em tempo real na sua área do cliente.' },
      { q: 'Posso trocar ou devolver um produto?', a: 'Sim, seguindo nossa política de trocas e devoluções. Entre em contato com a Central de Atendimento informando o número do seu pedido.' },
      { q: 'Meus dados estão seguros?', a: 'Sim. Seus dados são usados apenas para processar o pedido e nunca são compartilhados. Todo o site utiliza conexão segura.' }
    ],
    footer: {
      about: 'Loja online de produtos eróticos com atendimento humano, embalagem discreta e entrega para todo o Brasil.',
      phone: '(11) 4810-6810',
      email: 'sac@brincardedesejo.com.br',
      hours1: 'Seg. a Sex. das 8h às 18h',
      hours2: 'Sábados das 8h às 12h'
    }
  };

  function readSiteContent() {
    const stored = readJSON(STORAGE_KEYS.SITE_CONTENT, null);
    if (!stored) return JSON.parse(JSON.stringify(SITE_CONTENT_DEFAULTS));
    // Mescla com os padrões para tolerar versões salvas antes de novos campos existirem.
    return {
      theme: Object.assign({}, SITE_CONTENT_DEFAULTS.theme, stored.theme),
      hero: Object.assign({}, SITE_CONTENT_DEFAULTS.hero, stored.hero),
      carousel: Array.isArray(stored.carousel) && stored.carousel.length ? stored.carousel : SITE_CONTENT_DEFAULTS.carousel,
      flashSale: Object.assign({}, SITE_CONTENT_DEFAULTS.flashSale, stored.flashSale),
      about: Object.assign({}, SITE_CONTENT_DEFAULTS.about, stored.about),
      spotlight: Object.assign({}, SITE_CONTENT_DEFAULTS.spotlight, stored.spotlight),
      faq: Array.isArray(stored.faq) && stored.faq.length ? stored.faq : SITE_CONTENT_DEFAULTS.faq,
      footer: Object.assign({}, SITE_CONTENT_DEFAULTS.footer, stored.footer)
    };
  }

  const SiteContentRepository = {
    get() {
      return resolveAsync(readSiteContent());
    },
    update(partial) {
      const current = readSiteContent();
      const merged = Object.assign({}, current, partial);
      writeJSON(STORAGE_KEYS.SITE_CONTENT, merged);
      return resolveAsync(merged);
    },
    resetDefaults() {
      writeJSON(STORAGE_KEYS.SITE_CONTENT, SITE_CONTENT_DEFAULTS);
      return resolveAsync(JSON.parse(JSON.stringify(SITE_CONTENT_DEFAULTS)));
    }
  };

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
     * TODO INTEGRAÇÃO: trocar por POST /api/orders quando houver backend.
     * O código Pix já é real (ver js/pixConfig.js e js/pixPayload.js) — só a
     * confirmação de pagamento continua manual (feita pelo admin), já que
     * confirmação automática exige um servidor recebendo o webhook do banco.
     */
    create({ userId, customerName, items, total }) {
      const orders = readJSON(STORAGE_KEYS.ORDERS, []);
      const now = new Date();
      const orderNumber = nextOrderNumber();

      const order = {
        id: generateId('order'),
        number: orderNumber,
        userId,
        customerName,
        items, // [{ productId, name, price, qty }]
        total,
        date: now.toLocaleDateString('pt-BR'),
        time: now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
        createdAt: now.toISOString(),
        status: 'Aguardando Pagamento',
        // Código Pix real (copia-e-cola), gerado com a chave configurada em
        // js/pixConfig.js. O valor e o identificador (txid) mudam a cada pedido.
        pixPayload: global.PixPayload.build({
          chave: global.PixConfig.chave,
          nome: global.PixConfig.nomeBeneficiario,
          cidade: global.PixConfig.cidadeBeneficiario,
          valor: total,
          txid: `PEDIDO${orderNumber}`
        }),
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
    SiteContent: SiteContentRepository,
    KEYS: STORAGE_KEYS
  };
})(window);
