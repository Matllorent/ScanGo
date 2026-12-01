export interface Translations {
  es?: { name?: string; description?: string };
  en?: { name?: string; description?: string };
  pt?: { name?: string; description?: string };
  [key: string]: any;
}

export interface User {
  id: string;
  email: string;
  password?: string;
  name?: string;
  organizationId?: string;
  email_confirmed_at?: string | null;
  emailConfirmedAt?: string | null;
  created_at?: string;
  createdAt?: string;
  updated_at?: string;
  updatedAt?: string;
}

export interface Dish {
  id: string;
  categoryId: string;
  name: string;
  price: number;
  previous_price?: number | null;
  previousPrice?: number | null;
  description?: string;
  photoUrl?: string | null;
  photo_url?: string | null;
  outOfStock?: boolean;
  tags?: string[];
  is_chef_recommended?: boolean;
  isChefRecommended?: boolean;
  available_hours?: string[] | string;
  availableHours?: string[];
  available_days?: number[];
  availableDays?: number[];
  translations?: Translations;
}

export interface Category {
  id: string;
  name: string;
}

export interface DeliveryZone {
  name: string;
  fee: number;
}

export interface CustomCoupon {
  code: string;
  type: 'free_delivery' | 'percent';
  value: number;
  label?: string;
}

export interface TeamMember {
  email: string;
  role: 'admin' | 'waiter' | 'kitchen';
  name?: string;
  addedAt?: string;
}

export interface Subscription {
  status: 'active' | 'trialing' | 'past_due' | 'canceled' | 'paused';
  plan?: string;
  planId?: string;
  validUntil?: string;
  provider?: string;
  customerId?: string;
  subscriptionId?: string;
  created_at?: string;
  createdAt?: string;
}

export interface Analytics {
  visits: number;
  orders: number;
  reservations: number;
  waiterCalls: number;
  lastUpdated?: string;
}

export interface WifiConfig {
  ssid: string;
  password: string;
}

export interface Branch {
  id: string;
  restaurantId?: string;
  name: string;
  slug: string;
  address?: string;
  phone?: string;
  scheduleActiveHours?: string;
  tableCount?: number;
  overridePrices?: Record<string, number>;
  customDishes?: Dish[];
  createdAt?: string;
}

export interface Organization {
  id: string;
  name: string;
  ownerUserId: string;
  restaurantIds: string[];
  createdAt: string;
}

export interface Restaurant {
  id: string;
  organizationId?: string;
  user_id?: string;
  userId: string;
  name: string;
  biz_name?: string;
  bizName?: string;
  slug: string;
  slogan?: string;
  currency: string;
  phone: string;
  theme?: string;
  themeFont?: string;
  wifi?: WifiConfig;
  instagram?: string;
  googleReview?: string;
  allowReservations?: boolean;
  allowCoupons?: boolean;
  allowBillSplitter?: boolean;
  announcement?: string;
  paymentLink?: string;
  scheduleEnabled?: boolean;
  scheduleActiveHours?: string;
  tableCount?: number;
  logo_url?: string | null;
  logoUrl?: string | null;
  categories: Category[];
  dishes: Dish[];
  branches?: Branch[];
  delivery_zones?: DeliveryZone[];
  deliveryZones?: DeliveryZone[];
  customCoupons?: CustomCoupon[];
  teamMembers?: TeamMember[];
  subscription?: Subscription;
  analytics?: Analytics;
  created_at?: string;
  createdAt?: string;
  updated_at?: string;
  updatedAt?: string;
}

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface PushSubscription {
  id: string;
  user_id?: string;
  restaurant_id?: string;
  endpoint: string;
  keys: PushSubscriptionKeys;
  created_at: string;
}

export interface OrderItemSnapshot {
  dishId: string;
  name: string;
  unitPrice: number;
  unitPriceInCents: number;
  quantity: number;
  totalItemAmount: number;
  totalItemAmountInCents: number;
  categoryName?: string;
  optionsSnapshot?: Record<string, any>;
  snapshotTimestamp: string;
}

export interface Order {
  id: string;
  restaurant_id?: string;
  restaurantId: string;
  branchId?: string;
  table_number?: string;
  tableNumber?: number | string;
  items_snapshot?: OrderItemSnapshot[];
  itemsSnapshot?: OrderItemSnapshot[];
  amount?: number;
  amount_in_cents?: number;
  total: number;
  currency: string;
  status: 'pending' | 'preparing' | 'delivered' | 'cancelled' | 'completed';
  customer_name?: string;
  customerName?: string;
  customer_phone?: string;
  customerPhone?: string;
  delivery_address?: string;
  deliveryAddress?: string;
  notes?: string;
  /** Modalidad del pedido (F0 Mozos/Cocina). Filas históricas → LOCAL. */
  order_mode?: 'LOCAL' | 'DELIVERY' | 'TAKEAWAY';
  orderMode?: 'LOCAL' | 'DELIVERY' | 'TAKEAWAY';
  /** Canal de origen, decidido SIEMPRE por el server (Fase 2 comandero). */
  source?: 'customer' | 'staff' | 'kiosk';
  waiter_id?: string | null;
  waiterId?: string | null;
  table_id?: string | null;
  tableId?: string | null;
  /** Takeaway Programado (73ª): retiro programado + lead usado en el alta. */
  scheduled_for?: string | null;
  scheduledFor?: string | null;
  scheduled_lead_minutes?: number | null;
  scheduledLeadMinutes?: number | null;
  /** Etiqueta "hoy 10:30 hs" en el huso del dueño (quote/track). */
  scheduledLabel?: string;
  created_at: string;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface Webhook {
  id: string | number;
  provider: 'mercadopago' | 'stripe' | 'dlocal' | 'lemonsqueezy' | string;
  event_id?: string;
  event?: string;
  payload?: Record<string, any>;
  data?: Record<string, any>;
  timestamp?: string | Date;
  status?: 'received' | 'processed' | 'failed';
  signature?: string;
  error?: string;
}

export interface Review {
  id: string;
  restaurant_id: string;
  restaurantId?: string;
  rating: number;
  comment: string;
  author_photo_url?: string | null;
  authorPhotoUrl?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

export interface ProcessedWebhook {
  id?: string | number;
  provider: string;
  event_id: string;
  processed_at: string;
}

export interface HealthStatus {
  status: 'healthy' | 'degraded';
  timestamp: string;
  uptimeSeconds: number;
  environment: string;
  database: {
    connected: boolean;
    provider: string;
    latencyMs: number;
  };
  memory: {
    heapUsedMb: number;
    heapTotalMb: number;
    rssMb: number;
  };
}

// ── Fidelización Dual (local + red global) ────────────────────────────────
export interface LoyaltyAccount {
  id: string;
  restaurantId?: string;
  customerPhone: string;           // E.164 normalizado (sin +)
  phoneMasked?: string;
  visits: number;
  points: number;
  stamps: number;
  level?: string;
  levelName?: string;
  multiplier?: number;
  consentMarketing?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface LoyaltyLedger {
  id: string;
  restaurantId?: string;
  customerPhone: string;
  kind: 'order' | 'order_global' | 'redemption' | 'adjustment';
  pointsDelta: number;
  stampsDelta: number;
  metadata?: Record<string, any>;
  createdAt?: string;
}

export interface LoyaltyRedemption {
  id: string;
  restaurantId?: string;
  code: string;
  status: 'live' | 'used' | 'expired' | 'revoked';
  usedAt?: string | null;
  usedOrderId?: string | null;
  phoneMasked?: string;
  createdAt?: string;
  updatedAt?: string;
}

// ── Cupones de Recupero (Winback) ─────────────────────────────────────────
export interface RecoveryCoupon {
  id: string;
  restaurantId: string;
  code: string;
  status: 'live' | 'used' | 'expired' | 'revoked';
  expiresAt?: string | null;
  usedAt?: string | null;
  usedOrderId?: string | null;
  boundPhone?: string;             // Nunca exponer en payload público
  phoneMasked?: string;
  createdAt?: string;
  revokedAt?: string | null;
}

// ── Sistema de Mozos y Cocina (Fase 1-3) ─────────────────────────────────
export interface Staff {
  id: string;
  restaurantId: string;
  name: string;
  role: 'waiter' | 'kitchen';
  active: boolean;
  credentialHash?: string;
  credentialUpdatedAt?: string | null;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface StaffSession {
  id: string;
  staffId: string;
  tokenHash: string;
  expiresAt: string;
  lastSeenAt?: string | null;
  endedAt?: string | null;
  revokedAt?: string | null;
  createdAt?: string;
}

// ── Reservas ──────────────────────────────────────────────────────────────
export interface Reservation {
  id: string;
  restaurantId: string;
  customerName: string;
  customerPhone?: string | null;
  customerEmail?: string | null;
  pax: number;
  paxLabel?: string;
  date: string;                    // ISO local (YYYY-MM-DD)
  time: string;                    // HH:MM
  status: 'requested' | 'confirmed' | 'seated' | 'no_show' | 'cancelled';
  note?: string | null;
  cancelReason?: string | null;
  waLink?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

// ── El Cierre Nocturno (F1) ───────────────────────────────────────────────
export interface NightSummary {
  restaurantId: string;
  localDay: string;                // YYYY-MM-DD en huso del dueño
  orders: number;
  revenueCents: number;            // Sin propinas
  tipsCents: number;               // Propinas aparte
  avgTicketCents: number;
  peakHour?: { hour: number; count: number; label: string } | null;
  topDishes?: Array<{ name: string; qty: number }>;
  firstOrderLabel?: string | null;
  lastOrderLabel?: string | null;
  counts?: { truncated?: boolean };
  createdAt?: string;
}

// ── Notificaciones y Eventos ──────────────────────────────────────────────
export interface NotificationEvent {
  id: string;
  restaurantId?: string;
  tenantId?: string;
  userId?: string;
  type: string;
  data?: Record<string, any>;
  createdAt?: string;
  isRead?: boolean;
}

// ── Perfil de Cliente (Club) ──────────────────────────────────────────────
export interface CustomerProfile {
  id: string;
  phone: string;                   // E.164 normalizado
  phoneMasked?: string;
  name?: string | null;
  email?: string | null;
  visits?: number;
  restaurantsVisited?: number;
  consentMarketing?: boolean;
  optOut?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

// ── Takeaway Programado (73ª) ─────────────────────────────────────────────
export interface PickupConfig {
  intervalMinutes: number;         // 5 | 10 | 15 | 20 | 30 | 60
  maxPerSlot: number;              // 1..50
  leadMinutes?: number | null;     // Opcional; si es null se deriva de p50
}

export interface PickupSlot {
  dayKey: string;                  // YYYY-MM-DD en huso del dueño
  time: string;                    // HH:MM
  label: string;                   // "hoy 10:30 hs" / "mañana 09:15 hs"
  available: boolean;
  ordersCount: number;
  maxPerSlot: number;
}

export interface PickupBundle {
  allowed: boolean;
  config: PickupConfig | null;
  leadMinutes: number | null;
  slots: PickupSlot[];
  generatedAt: string;
}
