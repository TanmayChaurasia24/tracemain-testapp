import { Router } from 'express';

const PROMO_RULES = {
  SAVE10: (subtotal) => subtotal * 0.1,
  SAVE20: (subtotal) => subtotal * 0.2,
  FLAT15: (subtotal) => Math.min(subtotal, 15),
};

const SUPPORTED_PROMO_CODES = Object.keys(PROMO_RULES);

/**
 * Round a monetary amount to two decimal places.
 * @param {number} value
 * @returns {number}
 */
function roundCurrency(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Validate the request payload for POST /api/orders/estimate.
 * @param {unknown} body
 * @returns {{ error: string } | { items: Array<{ price: number, quantity: number }>, promoCode: string | null }}
 */
function validateEstimatePayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Request body must be a JSON object' };
  }

  const { items, promoCode } = body;

  if (!Array.isArray(items) || items.length === 0) {
    return { error: 'items must be a non-empty array' };
  }

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return { error: `items[${i}] must be an object with price and quantity` };
    }
    if (typeof item.price !== 'number' || !Number.isFinite(item.price) || item.price < 0) {
      return { error: `items[${i}].price must be a non-negative finite number` };
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      return { error: `items[${i}].quantity must be a positive integer` };
    }
  }

  let normalizedPromo = null;
  if (promoCode !== undefined && promoCode !== null) {
    if (typeof promoCode !== 'string') {
      return { error: 'promoCode must be a string' };
    }
    const trimmed = promoCode.trim().toUpperCase();
    if (trimmed.length > 0) {
      if (!Object.hasOwn(PROMO_RULES, trimmed)) {
        return {
          error: `Unsupported promoCode "${trimmed}". Supported codes: ${SUPPORTED_PROMO_CODES.join(', ')}`,
        };
      }
      normalizedPromo = trimmed;
    }
  }

  return { items, promoCode: normalizedPromo };
}

/**
 * Calculate order subtotal, discount, and total.
 * @param {Array<{ price: number, quantity: number }>} items
 * @param {string | null} promoCode
 * @returns {{ subtotal: number, discount: number, total: number, promoCode: string | null }}
 */
function calculateEstimate(items, promoCode) {
  const rawSubtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const subtotal = roundCurrency(rawSubtotal);
  const rawDiscount = promoCode ? PROMO_RULES[promoCode](subtotal) : 0;
  const discount = roundCurrency(Math.min(subtotal, rawDiscount));
  const total = roundCurrency(Math.max(0, subtotal - discount));

  return { subtotal, discount, total, promoCode };
}

/**
 * Create router for order-related endpoints.
 * @returns {import('express').Router}
 */
export function createOrdersRouter() {
  const router = Router();

  router.post('/estimate', (req, res) => {
    const validation = validateEstimatePayload(req.body);
    if ('error' in validation) {
      return res.status(400).json({ error: validation.error });
    }

    const estimate = calculateEstimate(validation.items, validation.promoCode);
    return res.status(200).json(estimate);
  });

  return router;
}
