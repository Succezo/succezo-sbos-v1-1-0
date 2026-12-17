import { DEFAULT_PRODUCTS } from '../data/defaultProducts';
import {
  createOrderInFirestore,
  saveProductToFirestore,
  subscribeOrders,
  subscribeProducts,
  updateOrderStatusInFirestore,
} from '../firebase/firestoreService';
import type {
  CartItem,
  CustomerProfile360,
  MarketingIntegrationConfig,
  OrderItem,
  ProductItem,
  TenantBusinessProfile,
} from '../types';
import { formatCurrency } from '../utils/currencyFormatter';
import type { OfflineOutboxItem } from '../utils/offlineOutbox';
import type {
  CheckoutExecutionResult,
  CheckoutOrderInput,
  ICommerceService,
  IEventBridge,
  IPersistencePort,
} from './contracts';

const PRODUCTS_STORAGE_KEY = 'sest_products_v1';
const CART_STORAGE_KEY = 'sest_cart_v1';
const ORDERS_STORAGE_KEY = 'sest_orders_v1';

const SAMPLE_ORDERS: OrderItem[] = [
  {
    id: 'ord-sample-1',
    orderNumber: 'ORD-7A92E',
    clientName: 'Raghavendra Nair',
    clientEmail: 'raghavendra@nakshatra-retail.in',
    items: [
      {
        productId: 'prod-1',
        title: 'Succezo Cloud Ledger & GST Node S.01',
        quantity: 1,
        price: 9500,
        formattedPrice: formatCurrency(9500),
      },
    ],
    total: 9500,
    formattedTotal: formatCurrency(9500),
    status: 'processing',
    paymentMethod: 'upi_qr',
    shippingAddress: 'Bandra Kurla Complex, Mumbai 400051',
    createdAt: 'Yesterday at 16:30',
  },
];

/**
 * Commerce, Storefront Catalog, Cart & Checkout Service Container.
 * Communicates with Finance and CRM exclusively via canonical Event Bus (`orderCreated`)
 * without any direct cross-domain imports or concrete service dependencies.
 */
export class CommerceService implements ICommerceService {
  readonly serviceId = 'commerce' as const;

  constructor(
    private readonly persistence: IPersistencePort,
    private readonly eventBus: IEventBridge,
    private readonly readUpdatedCustomers?: () => CustomerProfile360[]
  ) {}

  getSampleOrders(): OrderItem[] {
    return SAMPLE_ORDERS;
  }

  loadInitialProducts(): ProductItem[] {
    return this.persistence.readLocal<ProductItem[]>(PRODUCTS_STORAGE_KEY, DEFAULT_PRODUCTS);
  }

  loadInitialCart(): CartItem[] {
    return this.persistence.readLocal<CartItem[]>(CART_STORAGE_KEY, []);
  }

  loadInitialOrders(isCleanProduction: boolean): OrderItem[] {
    return this.persistence.readLocal<OrderItem[]>(
      ORDERS_STORAGE_KEY,
      isCleanProduction ? [] : SAMPLE_ORDERS
    );
  }

  async hydrateFromSnapshots(outbox: OfflineOutboxItem[]): Promise<{
    products?: ProductItem[];
    orders?: OrderItem[];
  }> {
    const [snapProducts, snapOrders] = await Promise.all([
      this.persistence.loadSnapshot<ProductItem[]>('global', 'products'),
      this.persistence.loadSnapshot<OrderItem[]>('global', 'orders'),
    ]);

    const result: { products?: ProductItem[]; orders?: OrderItem[] } = {};
    if (snapProducts?.data) {
      result.products = await this.persistence.reconcileWithOutbox(
        'products',
        snapProducts.data,
        outbox
      );
    }
    if (snapOrders?.data) {
      result.orders = await this.persistence.reconcileWithOutbox(
        'orders',
        snapOrders.data,
        outbox
      );
    }
    return result;
  }

  persistLocalAndSnapshots(
    isIdbReady: boolean,
    state: { products: ProductItem[]; cart: CartItem[]; orders: OrderItem[] }
  ): void {
    this.persistence.writeLocal(PRODUCTS_STORAGE_KEY, state.products);
    this.persistence.writeLocal(CART_STORAGE_KEY, state.cart);
    this.persistence.writeLocal(ORDERS_STORAGE_KEY, state.orders);
    if (isIdbReady) {
      void this.persistence.saveSnapshot('global', 'products', state.products);
      void this.persistence.saveSnapshot('global', 'orders', state.orders);
    }
  }

  addToCart(cart: CartItem[], product: ProductItem): CartItem[] {
    const existing = cart.find((item) => item.product.id === product.id);
    if (existing) {
      return cart.map((item) =>
        item.product.id === product.id ? { ...item, quantity: item.quantity + 1 } : item
      );
    }
    return [...cart, { product, quantity: 1 }];
  }

  updateCartQuantity(cart: CartItem[], productId: string, quantity: number): CartItem[] {
    if (quantity <= 0) {
      return this.removeFromCart(cart, productId);
    }
    return cart.map((item) =>
      item.product.id === productId ? { ...item, quantity } : item
    );
  }

  removeFromCart(cart: CartItem[], productId: string): CartItem[] {
    return cart.filter((item) => item.product.id !== productId);
  }

  updateProductStock(
    tenantId: string,
    products: ProductItem[],
    productId: string,
    newStock: number
  ): ProductItem[] {
    const updated = products.map((p) => (p.id === productId ? { ...p, stock: newStock } : p));
    const target = updated.find((p) => p.id === productId);
    if (target) {
      void this.persistence.persistWithOutbox({
        collectionPath: 'products',
        docId: target.id,
        tenantId,
        payload: target,
        remoteFn: () => saveProductToFirestore(target),
      });
    }
    return updated;
  }

  updateOrderStatus(
    tenantId: string,
    orders: OrderItem[],
    orderId: string,
    status: OrderItem['status'],
    tracking?: string,
    carrier?: string
  ): OrderItem[] {
    const next = orders.map((o) =>
      o.id === orderId
        ? {
            ...o,
            status,
            ...(tracking ? { trackingNumber: tracking } : {}),
            ...(carrier ? { carrier } : {}),
          }
        : o
    );
    void this.persistence.persistWithOutbox({
      collectionPath: 'orders',
      docId: orderId,
      tenantId,
      payload: {
        status,
        ...(tracking ? { trackingNumber: tracking } : {}),
        ...(carrier ? { carrier } : {}),
      },
      remoteFn: () => updateOrderStatusInFirestore(orderId, status),
      opType: 'update',
    });
    return next;
  }

  async executeCheckout(params: {
    tenantProfile: TenantBusinessProfile;
    cart: CartItem[];
    products: ProductItem[];
    customers: CustomerProfile360[];
    marketingConfig: MarketingIntegrationConfig;
    orderData: CheckoutOrderInput;
  }): Promise<CheckoutExecutionResult> {
    const { tenantProfile, cart, products, customers, marketingConfig, orderData } = params;
    const lineItems = cart.map((c) => ({
      productId: c.product.id,
      title: c.product.title,
      quantity: c.quantity,
      price: c.product.price,
      formattedPrice: c.product.formattedPrice,
    }));

    let serverTotal = cart.reduce((acc, it) => acc + it.product.price * it.quantity, 0);
    let orderNumber = `ORD-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;
    let serverOrderId = '';

    if (this.persistence.isOnline()) {
      const resp = await fetch('/api/v1/orders/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Tenant-ID': tenantProfile.tenantId,
        },
        body: JSON.stringify({
          clientName: orderData.clientName,
          clientEmail: orderData.clientEmail,
          shippingAddress: orderData.shippingAddress,
          shippingPincode: orderData.shippingPincode,
          paymentMethod: orderData.paymentMethod,
          discountCode: orderData.discountCode,
          discountPercent: orderData.discountPercent,
          items: lineItems,
        }),
      });
      const json = await resp.json();
      if (!resp.ok || !json?.success) {
        throw new Error(json?.error || 'Order validation failed on server.');
      }
      const computed = Number(json.recomputedTotal ?? json.total);
      if (Number.isFinite(computed) && computed >= 0) {
        serverTotal = computed;
      }
      orderNumber = String(json.orderNumber);
      if (json.orderId) {
        serverOrderId = String(json.orderId);
      }
    }

    const carrierName =
      marketingConfig.indianLogistics?.carriers.find(
        (c) => c.id === marketingConfig.indianLogistics?.defaultCarrier
      )?.name || 'Blue Dart Apex Express';
    const awbNumber = `BLD-MUM-${Math.floor(100000 + Math.random() * 900000)}`;

    const newOrderPayload: Omit<OrderItem, 'id' | 'createdAt'> = {
      orderNumber,
      clientName: orderData.clientName,
      clientEmail: orderData.clientEmail,
      items: lineItems,
      total: serverTotal,
      formattedTotal: formatCurrency(serverTotal),
      status: 'pending',
      paymentMethod: orderData.paymentMethod,
      shippingAddress: orderData.shippingAddress,
      shippingPincode: orderData.shippingPincode || '400051',
      carrier: carrierName,
      awbNumber,
      trackingNumber: awbNumber,
    };

    let createdOrderId = serverOrderId || `ord-${Date.now()}`;
    if (this.persistence.isOnline() && this.persistence.hasAuthenticatedSession()) {
      try {
        createdOrderId = await createOrderInFirestore(newOrderPayload);
      } catch {
        await this.persistence.enqueueMutation({
          opType: 'upsert',
          collectionPath: 'orders',
          docId: createdOrderId,
          tenantId: tenantProfile.tenantId,
          payload: { ...newOrderPayload, createdAt: new Date().toISOString() },
        });
      }
    } else if (!this.persistence.isOnline()) {
      await this.persistence.enqueueMutation({
        opType: 'upsert',
        collectionPath: 'orders',
        docId: createdOrderId,
        tenantId: tenantProfile.tenantId,
        payload: { ...newOrderPayload, createdAt: new Date().toISOString() },
      });
    }

    const confirmedOrder: OrderItem = {
      ...newOrderPayload,
      id: createdOrderId,
      createdAt: new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    };

    // Stock sync across catalog
    const qtyByProductId = new Map<string, number>();
    lineItems.forEach((li) => {
      qtyByProductId.set(li.productId, (qtyByProductId.get(li.productId) || 0) + li.quantity);
    });

    let updatedProducts = products;
    if (qtyByProductId.size > 0) {
      updatedProducts = products.map((p) => {
        const bought = qtyByProductId.get(p.id);
        return bought ? { ...p, stock: Math.max(0, (p.stock || 0) - bought) } : p;
      });
      updatedProducts
        .filter((p) => qtyByProductId.has(p.id))
        .forEach((p) => {
          void this.persistence.persistWithOutbox({
            collectionPath: 'products',
            docId: p.id,
            tenantId: tenantProfile.tenantId,
            payload: p,
            remoteFn: () => saveProductToFirestore(p),
          });
        });
    }

    // Canonical Cross-Module Event Bus broadcast: triggers Finance (auto-journal) and CRM (Customer 360) without direct imports
    this.eventBus.emit(
      'orderCreated',
      {
        orderId: createdOrderId,
        orderNumber,
        tenantId: tenantProfile.tenantId,
        baseCurrency: tenantProfile.baseCurrency || 'INR',
        clientName: orderData.clientName,
        clientEmail: orderData.clientEmail,
        shippingAddress: orderData.shippingAddress,
        paymentMethod: orderData.paymentMethod,
        totalAmount: serverTotal,
        lineItems,
        existingCustomers: customers,
      },
      {
        sourceModule: 'commerce',
        tenantId: tenantProfile.tenantId,
        idempotencyKey: `orderCreated:${tenantProfile.tenantId}:${orderNumber}`,
      }
    );

    this.eventBus.emit(
      'commerce:order_placed',
      {
        order: confirmedOrder,
        tenantId: tenantProfile.tenantId,
        baseCurrency: tenantProfile.baseCurrency || 'INR',
      },
      { sourceModule: 'commerce', tenantId: tenantProfile.tenantId }
    );

    const syncedCustomers = this.readUpdatedCustomers?.();
    const updatedCustomers =
      syncedCustomers && syncedCustomers.length > 0 ? syncedCustomers : customers;

    return {
      order: confirmedOrder,
      orderNumber,
      updatedProducts,
      updatedCustomers,
    };
  }

  subscribePublicCatalog(onProducts: (items: ProductItem[]) => void): () => void {
    return subscribeProducts(
      (items) => {
        if (items && items.length > 0) {
          void this.persistence.reconcileWithOutbox('products', items).then(onProducts);
        }
      },
      (err) => console.warn('Products sync note:', err.message)
    );
  }

  subscribeOrders(
    isStaffMember: boolean,
    onOrders: (items: OrderItem[]) => void
  ): () => void {
    return subscribeOrders(
      (items) => {
        void this.persistence.reconcileWithOutbox('orders', items).then(onOrders);
      },
      (err) => console.warn('Orders sync note:', err.message),
      isStaffMember
    );
  }
}
