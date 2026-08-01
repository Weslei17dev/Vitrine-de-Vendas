/* ============================================================================
   adminPanel.js
   ----------------------------------------------------------------------------
   Painel administrativo: dashboard com indicadores, tabela de clientes,
   tabela de pedidos (com alteração de status) e gerenciamento de produtos.
   Também cuida das notificações de novos pedidos (toast + destaque + som).
   ============================================================================ */

(function (global) {
  'use strict';

  const knownOrderIds = new Set(); // pedidos já vistos nesta sessão do painel
  const recentlyNewIds = new Set(); // usados só para o destaque visual temporário
  let pollingHandle = null;
  let bootstrapped = false; // evita notificar pedidos que já existiam ao abrir o painel
  let editingProductId = null;

  // ==========================================================================
  // DASHBOARD
  // ==========================================================================
  function renderDashboard(orders, customers) {
    const totalOrders = document.getElementById('admin-kpi-total-orders');
    const totalRevenue = document.getElementById('admin-kpi-revenue');
    const pendingOrders = document.getElementById('admin-kpi-pending');
    const paidOrders = document.getElementById('admin-kpi-paid');
    const totalCustomers = document.getElementById('admin-kpi-customers');
    if (!totalOrders) return;

    const revenue = orders
      .filter((o) => !['Cancelado', 'Aguardando Pagamento', 'Aguardando Confirmação'].includes(o.status))
      .reduce((sum, o) => sum + o.total, 0);

    const pendingCount = orders.filter((o) =>
      ['Aguardando Pagamento', 'Aguardando Confirmação'].includes(o.status)
    ).length;
    const paidCount = orders.filter((o) => o.status === 'Pago').length;

    totalOrders.textContent = orders.length;
    totalRevenue.textContent = Utils.formatCurrency(revenue);
    pendingOrders.textContent = pendingCount;
    paidOrders.textContent = paidCount;
    totalCustomers.textContent = customers.length;

    renderRecentOrdersWidget(orders.slice(0, 5));
  }

  function renderRecentOrdersWidget(orders) {
    const container = document.getElementById('admin-recent-orders');
    if (!container) return;

    if (!orders.length) {
      container.innerHTML = `<div class="empty-state empty-state--inline"><p>Nenhum pedido ainda.</p></div>`;
      return;
    }

    container.innerHTML = orders
      .map(
        (o) => `
        <div class="recent-order-row">
          <span class="recent-order-row__number">#${o.number}</span>
          <span>${Utils.escapeHtml(o.customerName)}</span>
          <span>${Utils.formatCurrency(o.total)}</span>
          ${Utils.statusBadgeHtml(o.status)}
        </div>`
      )
      .join('');
  }

  // ==========================================================================
  // CLIENTES
  // ==========================================================================
  function renderCustomersTable(customers) {
    const tbody = document.getElementById('admin-customers-tbody');
    if (!tbody) return;

    if (!customers.length) {
      tbody.innerHTML = `<tr><td colspan="5" class="empty-cell">Nenhum cliente cadastrado ainda.</td></tr>`;
      return;
    }

    tbody.innerHTML = customers
      .map(
        (c) => `
        <tr>
          <td>${Utils.escapeHtml(c.name)}</td>
          <td>${Utils.escapeHtml(c.phone)}</td>
          <td>${Utils.escapeHtml(c.email)}</td>
          <td>${Utils.escapeHtml(c.city)}${c.state ? '/' + Utils.escapeHtml(c.state) : ''}</td>
          <td><strong>${Utils.formatCurrency(c.totalSpent)}</strong></td>
        </tr>`
      )
      .join('');
  }

  // ==========================================================================
  // PEDIDOS
  // ==========================================================================
  const ALL_STATUSES = [...DataService.Orders.STATUS_FLOW, DataService.Orders.STATUS_CANCELLED];

  function statusSelectHtml(order) {
    return `
      <select class="status-select" data-action="change-status" data-id="${order.id}">
        ${ALL_STATUSES.map(
          (s) => `<option value="${Utils.escapeHtml(s)}" ${s === order.status ? 'selected' : ''}>${Utils.escapeHtml(s)}</option>`
        ).join('')}
      </select>`;
  }

  function orderRowHtml(order) {
    const itemsPreview = order.items.map((i) => `${i.qty}x ${i.name}`).join(', ');
    const isNew = recentlyNewIds.has(order.id);
    return `
      <tr data-id="${order.id}" class="${isNew ? 'row-highlight' : ''}">
        <td><strong>#${order.number}</strong></td>
        <td>${Utils.escapeHtml(order.customerName)}</td>
        <td class="cell-truncate" title="${Utils.escapeHtml(itemsPreview)}">${Utils.escapeHtml(itemsPreview)}</td>
        <td>${Utils.formatCurrency(order.total)}</td>
        <td>${Utils.escapeHtml(order.date)}</td>
        <td>${Utils.escapeHtml(order.time)}</td>
        <td>${statusSelectHtml(order)}</td>
        <td>
          <button class="btn btn--outline btn--sm" data-action="view-order" data-id="${order.id}">
            <i class="fa-solid fa-eye"></i>
          </button>
        </td>
      </tr>`;
  }

  function renderOrdersTable(orders) {
    const tbody = document.getElementById('admin-orders-tbody');
    if (!tbody) return;

    if (!orders.length) {
      tbody.innerHTML = `<tr><td colspan="8" class="empty-cell">Nenhum pedido realizado ainda.</td></tr>`;
      return;
    }

    tbody.innerHTML = orders.map(orderRowHtml).join('');
  }

  function handleStatusChange(orderId, newStatus) {
    DataService.Orders.updateStatus(orderId, newStatus).then(() => {
      Utils.showToast(`Status do pedido atualizado para "${newStatus}".`, 'success');
      loadAll(); // atualiza dashboard/tabelas imediatamente
    });
  }

  // ==========================================================================
  // PRODUTOS (CRUD completo — parte do "acesso total" do administrador)
  // ==========================================================================
  function productRowHtml(product) {
    return `
      <tr data-id="${product.id}">
        <td><span class="product-icon-badge" style="background:${product.color}22">${product.icon}</span></td>
        <td>${Utils.escapeHtml(product.name)}</td>
        <td>${Utils.escapeHtml(product.category)}</td>
        <td>${Utils.formatCurrency(product.price)}</td>
        <td>${product.stock ?? '-'}</td>
        <td>
          <span class="status-pill ${product.active === false ? 'status-pill--off' : 'status-pill--on'}">
            ${product.active === false ? 'Inativo' : 'Ativo'}
          </span>
        </td>
        <td class="table-actions">
          <button class="btn-icon" data-action="edit-product" data-id="${product.id}" title="Editar">
            <i class="fa-solid fa-pen"></i>
          </button>
          <button class="btn-icon btn-icon--danger" data-action="delete-product" data-id="${product.id}" title="Excluir">
            <i class="fa-solid fa-trash"></i>
          </button>
        </td>
      </tr>`;
  }

  function renderProductsTable(products) {
    const tbody = document.getElementById('admin-products-tbody');
    if (!tbody) return;

    if (!products.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-cell">Nenhum produto cadastrado.</td></tr>`;
      return;
    }
    tbody.innerHTML = products.map(productRowHtml).join('');
  }

  function openProductForm(product) {
    editingProductId = product ? product.id : null;
    const form = document.getElementById('form-product');
    form.reset();

    document.getElementById('product-form-title').textContent = product ? 'Editar Produto' : 'Novo Produto';

    if (product) {
      form.elements.name.value = product.name;
      form.elements.description.value = product.description;
      form.elements.price.value = product.price;
      form.elements.category.value = product.category;
      form.elements.icon.value = product.icon || '';
      form.elements.color.value = product.color || '#2A3B8F';
      form.elements.stock.value = product.stock ?? 0;
      form.elements.active.checked = product.active !== false;
    } else {
      form.elements.color.value = '#2A3B8F';
      form.elements.active.checked = true;
    }

    Utils.openModal('modal-product-form');
  }

  function handleProductFormSubmit(e) {
    e.preventDefault();
    const form = e.target;
    const payload = {
      name: form.elements.name.value.trim(),
      description: form.elements.description.value.trim(),
      price: parseFloat(form.elements.price.value) || 0,
      category: form.elements.category.value.trim() || 'Geral',
      icon: form.elements.icon.value.trim() || '🛍️',
      color: form.elements.color.value || '#2A3B8F',
      stock: parseInt(form.elements.stock.value, 10) || 0,
      active: form.elements.active.checked
    };

    if (!payload.name || !payload.description || payload.price <= 0) {
      Utils.showToast('Preencha nome, descrição e um preço válido.', 'warning');
      return;
    }

    const action = editingProductId
      ? DataService.Products.update(editingProductId, payload)
      : DataService.Products.create(payload);

    action.then(() => {
      Utils.closeModal('modal-product-form');
      Utils.showToast(editingProductId ? 'Produto atualizado.' : 'Produto criado.', 'success');
      editingProductId = null;
      loadProducts();
      if (global.ProductsModule) global.ProductsModule.loadAndRender();
    });
  }

  function handleDeleteProduct(productId) {
    if (!confirm('Tem certeza que deseja excluir este produto?')) return;
    DataService.Products.remove(productId).then(() => {
      Utils.showToast('Produto removido.', 'info');
      loadProducts();
      if (global.ProductsModule) global.ProductsModule.loadAndRender();
    });
  }

  function loadProducts() {
    DataService.Products.getAll().then(renderProductsTable);
  }

  // ==========================================================================
  // NAVEGAÇÃO ENTRE ABAS DO PAINEL
  // ==========================================================================
  function switchTab(tabName) {
    document.querySelectorAll('.admin-tab-panel').forEach((panel) => {
      panel.classList.toggle('is-active', panel.dataset.tabPanel === tabName);
    });
    document.querySelectorAll('[data-admin-tab]').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.adminTab === tabName);
    });
  }

  // ==========================================================================
  // NOTIFICAÇÕES DE NOVOS PEDIDOS
  // ==========================================================================
  function notifyNewOrder(order) {
    Utils.showToast(`${order.customerName} acabou de fazer um pedido de ${Utils.formatCurrency(order.total)}.`, 'order', {
      title: `Novo pedido #${order.number}!`,
      duration: 6000
    });
    Utils.playNotificationSound();

    const badge = document.getElementById('admin-notif-badge');
    if (badge) {
      const count = (parseInt(badge.textContent, 10) || 0) + 1;
      badge.textContent = count;
      badge.classList.remove('is-hidden');
    }

    recentlyNewIds.add(order.id);
    setTimeout(() => recentlyNewIds.delete(order.id), 8000);
  }

  function checkForNewOrders(orders) {
    if (!bootstrapped) {
      // Primeira carga: apenas memoriza os pedidos existentes, sem notificar.
      orders.forEach((o) => knownOrderIds.add(o.id));
      bootstrapped = true;
      return;
    }

    orders.forEach((order) => {
      if (!knownOrderIds.has(order.id)) {
        knownOrderIds.add(order.id);
        notifyNewOrder(order);
        DataService.Orders.markSeenByAdmin(order.id);
      }
    });
  }

  // ==========================================================================
  // CARREGAMENTO GERAL
  // ==========================================================================
  function loadAll() {
    return Promise.all([DataService.Orders.getAll(), DataService.Customers.getAll()]).then(
      ([orders, customers]) => {
        checkForNewOrders(orders);
        renderDashboard(orders, customers);
        renderCustomersTable(customers);
        renderOrdersTable(orders);
      }
    );
  }

  function startPolling() {
    stopPolling();
    pollingHandle = setInterval(loadAll, 3000);
  }

  function stopPolling() {
    if (pollingHandle) clearInterval(pollingHandle);
    pollingHandle = null;
  }

  // ==========================================================================
  // EVENTOS
  // ==========================================================================
  function wireEvents() {
    document.querySelectorAll('[data-admin-tab]').forEach((btn) =>
      btn.addEventListener('click', () => switchTab(btn.dataset.adminTab))
    );

    const ordersTbody = document.getElementById('admin-orders-tbody');
    if (ordersTbody) {
      ordersTbody.addEventListener('change', (e) => {
        if (e.target.matches('[data-action="change-status"]')) {
          handleStatusChange(e.target.dataset.id, e.target.value);
        }
      });
      ordersTbody.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action="view-order"]');
        if (btn) global.OrdersModule.showOrderDetail(btn.dataset.id);
      });
    }

    const productsTbody = document.getElementById('admin-products-tbody');
    if (productsTbody) {
      productsTbody.addEventListener('click', (e) => {
        const editBtn = e.target.closest('[data-action="edit-product"]');
        const delBtn = e.target.closest('[data-action="delete-product"]');
        if (editBtn) {
          DataService.Products.getById(editBtn.dataset.id).then(openProductForm);
        }
        if (delBtn) {
          handleDeleteProduct(delBtn.dataset.id);
        }
      });
    }

    const newProductBtn = document.getElementById('new-product-btn');
    if (newProductBtn) newProductBtn.addEventListener('click', () => openProductForm(null));

    const productForm = document.getElementById('form-product');
    if (productForm) productForm.addEventListener('submit', handleProductFormSubmit);

    const notifBell = document.getElementById('admin-notif-bell');
    if (notifBell) {
      notifBell.addEventListener('click', () => {
        const badge = document.getElementById('admin-notif-badge');
        if (badge) {
          badge.textContent = '0';
          badge.classList.add('is-hidden');
        }
        switchTab('pedidos');
      });
    }
  }

  function init() {
    wireEvents();
    switchTab('dashboard');
  }

  global.AdminPanelModule = {
    init,
    loadAll,
    startPolling,
    stopPolling,
    notifyNewOrder
  };
})(window);
