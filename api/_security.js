import { supabaseAdmin } from './_supabase.js';

// Authoritative Server-Side Catalog of Events & Ticket Prices (Fallback for static/demo events)
// Dynamic events created in /admin are fetched directly from Supabase.
export const AUTHORITATIVE_CATALOG = {
  'retro-rewind-aditya-narayan-2026': {
    title: 'RETRO REWIND - ADITYA NARAYAN LIVE',
    tickets: {
      'eb-silver-chair': { name: 'EB SILVER CHAIR', price: 999 },
      'eb-gold-chair': { name: 'EB GOLD CHAIR', price: 1499 },
      'eb-platinum-chair': { name: 'EB PLATINUM CHAIR', price: 1999 },
      'eb-diamond-sofa': { name: 'EB DIAMOND SOFA', price: 8999 }
    }
  },
  'mrl-test-1rs': {
    title: 'MRL LIVE TEST SHOW (₹1)',
    tickets: {
      'test-pass': { name: 'TEST PASS', price: 1 }
    }
  }
};

/**
 * Calculates authoritative server-side amount based on eventId and selected ticket items.
 * Queries Supabase first for dynamic admin-managed events, then falls back to static catalog.
 * @param {string} eventId
 * @param {Array<{id: string, quantity: number}>} items
 * @returns {Promise<{ valid: boolean, amountInRupees: number, error?: string }>}
 */
export async function calculateAuthoritativeAmount(eventId, items) {
  if (!eventId || typeof eventId !== 'string') {
    return { valid: false, amountInRupees: 0, error: 'Invalid event ID' };
  }

  const cleanEventId = eventId.trim();
  let ticketMap = null;

  // 1. Try authoritative Supabase lookup
  if (supabaseAdmin) {
    const { data: eventRow, error: eventErr } = await supabaseAdmin
      .from('events')
      .select('id, is_active, ticket_tiers(id, price, available)')
      .eq('id', cleanEventId)
      .maybeSingle();

    if (!eventErr && eventRow) {
      if (!eventRow.is_active) {
        return { valid: false, amountInRupees: 0, error: 'Event is no longer active' };
      }
      ticketMap = {};
      for (const tier of eventRow.ticket_tiers || []) {
        if (tier.available !== false) {
          ticketMap[tier.id] = { price: Number(tier.price) };
        }
      }
    }
  }

  // 2. Fallback to static catalog if not found in Supabase
  if (!ticketMap) {
    const fallbackEvent = AUTHORITATIVE_CATALOG[cleanEventId];
    if (!fallbackEvent) {
      return { valid: false, amountInRupees: 0, error: 'Unknown event' };
    }
    ticketMap = fallbackEvent.tickets;
  }

  if (!Array.isArray(items) || items.length === 0) {
    return { valid: false, amountInRupees: 0, error: 'At least one ticket must be selected' };
  }

  let total = 0;
  let totalTickets = 0;

  for (const item of items) {
    if (!item || !item.id || typeof item.quantity !== 'number') {
      return { valid: false, amountInRupees: 0, error: 'Invalid ticket structure' };
    }

    const qty = Math.floor(item.quantity);
    if (qty < 0 || qty > 10) {
      return { valid: false, amountInRupees: 0, error: 'Ticket quantity must be between 1 and 10' };
    }

    if (qty === 0) continue;

    const ticketConfig = ticketMap[item.id.trim()];
    if (!ticketConfig) {
      return { valid: false, amountInRupees: 0, error: `Invalid or unavailable ticket tier: ${item.id}` };
    }

    total += ticketConfig.price * qty;
    totalTickets += qty;
  }

  if (totalTickets === 0 || total <= 0) {
    return { valid: false, amountInRupees: 0, error: 'No tickets selected' };
  }

  return { valid: true, amountInRupees: total };
}

// In-Memory Rate Limiter (sliding window per IP/key)
const rateLimitMap = new Map();

/**
 * Rate limits requests per IP or identifier.
 * @param {string} key
 * @param {number} maxRequests
 * @param {number} windowMs
 * @returns {boolean} true if request allowed, false if limit exceeded
 */
export function isRateLimited(key, maxRequests = 20, windowMs = 60000) {
  const now = Date.now();
  const entry = rateLimitMap.get(key) || [];
  const validTimestamps = entry.filter(ts => now - ts < windowMs);

  if (validTimestamps.length >= maxRequests) {
    return true;
  }

  validTimestamps.push(now);
  rateLimitMap.set(key, validTimestamps);
  return false;
}

// Finite State Machine for Payment Lifecycle:
// CREATED -> PAYMENT_PENDING -> PAID
// or CREATED -> PAYMENT_PENDING -> FAILED / FRAUD_DETECTED
export const ORDER_STATES = {
  CREATED: 'CREATED',
  PAYMENT_PENDING: 'PAYMENT_PENDING',
  PAID: 'PAID',
  FAILED: 'FAILED',
  FRAUD_DETECTED: 'FRAUD_DETECTED'
};

const VALID_TRANSITIONS = {
  [ORDER_STATES.CREATED]: [ORDER_STATES.PAYMENT_PENDING, ORDER_STATES.FAILED],
  [ORDER_STATES.PAYMENT_PENDING]: [ORDER_STATES.PAID, ORDER_STATES.FAILED, ORDER_STATES.FRAUD_DETECTED],
  [ORDER_STATES.PAID]: [], // Terminal state. PAID cannot transition or be re-set!
  [ORDER_STATES.FAILED]: [],
  [ORDER_STATES.FRAUD_DETECTED]: []
};

// Global Order Store for Idempotency & Verification Tracking
// Maps transactionId -> { eventId, amountInRupees, customerMobile, customerEmail, createdAt, status, phonePeOrderId, verifiedAt }
const orderRegistry = globalThis.__MRL_ORDER_REGISTRY__ || new Map();
globalThis.__MRL_ORDER_REGISTRY__ = orderRegistry;

export async function registerOrder(transactionId, orderData) {
  const record = {
    ...orderData,
    status: ORDER_STATES.CREATED,
    createdAt: Date.now()
  };
  orderRegistry.set(transactionId, record);

  if (supabaseAdmin) {
    await supabaseAdmin.from('orders').upsert({
      transaction_id: transactionId,
      event_id: orderData.eventId,
      amount_in_rupees: orderData.amountInRupees,
      customer_mobile: orderData.mobile || null,
      customer_email: orderData.email || null,
      status: ORDER_STATES.CREATED,
      phonepe_order_id: orderData.phonePeOrderId || null
    });
  }
}

export async function getRegisteredOrder(transactionId) {
  if (supabaseAdmin) {
    const { data, error } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq('transaction_id', transactionId)
      .maybeSingle();

    if (!error && data) {
      return {
        eventId: data.event_id,
        amountInRupees: Number(data.amount_in_rupees),
        mobile: data.customer_mobile,
        email: data.customer_email,
        status: data.status,
        phonePeOrderId: data.phonepe_order_id,
        createdAt: new Date(data.created_at).getTime()
      };
    }
  }
  return orderRegistry.get(transactionId) || null;
}

export async function transitionOrderStatus(transactionId, nextState, metadata = {}) {
  const existing = await getRegisteredOrder(transactionId);
  if (!existing) {
    return { success: false, error: 'Order not found' };
  }

  const currentState = existing.status || ORDER_STATES.CREATED;

  // Idempotency: if already in target state, allow safe no-op
  if (currentState === nextState) {
    return { success: true, state: currentState, idempotent: true };
  }

  // Validate state transition according to state machine rules
  const allowedNext = VALID_TRANSITIONS[currentState] || [];
  if (!allowedNext.includes(nextState)) {
    return {
      success: false,
      error: `Illegal state transition from ${currentState} to ${nextState}`
    };
  }

  orderRegistry.set(transactionId, {
    ...existing,
    ...metadata,
    status: nextState,
    updatedAt: Date.now()
  });

  if (supabaseAdmin) {
    await supabaseAdmin
      .from('orders')
      .update({
        status: nextState,
        phonepe_order_id: metadata.phonePeOrderId || existing.phonePeOrderId || null,
        verified_at: metadata.verifiedAt ? new Date(metadata.verifiedAt).toISOString() : null,
        updated_at: new Date().toISOString()
      })
      .eq('transaction_id', transactionId);
  }

  return { success: true, state: nextState };
}

// Backward compatibility helper
export function updateRegisteredOrder(transactionId, updates) {
  const existing = orderRegistry.get(transactionId);
  if (existing) {
    orderRegistry.set(transactionId, { ...existing, ...updates });
  }
}

/**
 * Validates origin / CORS and applies security headers
 */
export function applySecurityHeaders(req, res, allowedMethods = ['POST']) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(self "https://mercury.phonepe.com" "https://mercury-uat.phonepe.com"), usb=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self';");

  const origin = req.headers.origin;
  const allowedOrigins = [
    'https://www.mrlevents.com',
    'https://mrlevents.com',
    'https://mrl-events.vercel.app'
  ];

  if (origin && (allowedOrigins.includes(origin) || origin.endsWith('.vercel.app'))) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }

  res.setHeader('Access-Control-Allow-Methods', allowedMethods.join(', '));
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}
