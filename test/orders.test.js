import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

describe('POST /api/orders/estimate', () => {
  let server;
  let baseUrl;

  before(async () => {
    const app = createApp();
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  async function postEstimate(payload) {
    const response = await fetch(`${baseUrl}/api/orders/estimate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const body = await response.json();
    return { status: response.status, body };
  }

  it('calculates subtotal, discount, and total without a promo code', async () => {
    const { status, body } = await postEstimate({
      items: [
        { price: 19.99, quantity: 2 },
        { price: 5.5, quantity: 1 },
      ],
    });

    assert.equal(status, 200);
    assert.deepEqual(body, {
      subtotal: 45.48,
      discount: 0,
      total: 45.48,
      promoCode: null,
    });
  });

  it('applies SAVE10 percentage promo code', async () => {
    const { status, body } = await postEstimate({
      items: [{ price: 50, quantity: 2 }],
      promoCode: 'SAVE10',
    });

    assert.equal(status, 200);
    assert.deepEqual(body, {
      subtotal: 100,
      discount: 10,
      total: 90,
      promoCode: 'SAVE10',
    });
  });

  it('normalizes lowercase and whitespace in SAVE20 promo code', async () => {
    const { status, body } = await postEstimate({
      items: [{ price: 25, quantity: 2 }],
      promoCode: '  save20 ',
    });

    assert.equal(status, 200);
    assert.deepEqual(body, {
      subtotal: 50,
      discount: 10,
      total: 40,
      promoCode: 'SAVE20',
    });
  });

  it('caps FLAT15 discount at subtotal so total never goes negative', async () => {
    const { status, body } = await postEstimate({
      items: [{ price: 10, quantity: 1 }],
      promoCode: 'FLAT15',
    });

    assert.equal(status, 200);
    assert.deepEqual(body, {
      subtotal: 10,
      discount: 10,
      total: 0,
      promoCode: 'FLAT15',
    });
  });

  it('treats blank promoCode as no promo code', async () => {
    const { status, body } = await postEstimate({
      items: [{ price: 20, quantity: 1 }],
      promoCode: '   ',
    });

    assert.equal(status, 200);
    assert.deepEqual(body, {
      subtotal: 20,
      discount: 0,
      total: 20,
      promoCode: null,
    });
  });

  it('returns 400 for missing or empty items', async () => {
    const missing = await postEstimate({});
    assert.equal(missing.status, 400);
    assert.match(missing.body.error, /items/i);

    const empty = await postEstimate({ items: [] });
    assert.equal(empty.status, 400);
    assert.match(empty.body.error, /items/i);
  });

  it('returns 400 for negative price or invalid quantity', async () => {
    const negPrice = await postEstimate({
      items: [{ price: -5, quantity: 1 }],
    });
    assert.equal(negPrice.status, 400);
    assert.match(negPrice.body.error, /price/i);

    const negQty = await postEstimate({
      items: [{ price: 10, quantity: -1 }],
    });
    assert.equal(negQty.status, 400);
    assert.match(negQty.body.error, /quantity/i);

    const zeroQty = await postEstimate({
      items: [{ price: 10, quantity: 0 }],
    });
    assert.equal(zeroQty.status, 400);
    assert.match(zeroQty.body.error, /quantity/i);

    const floatQty = await postEstimate({
      items: [{ price: 10, quantity: 1.5 }],
    });
    assert.equal(floatQty.status, 400);
    assert.match(floatQty.body.error, /quantity/i);
  });

  it('returns 400 for invalid or unsupported promoCode', async () => {
    const nonString = await postEstimate({
      items: [{ price: 10, quantity: 1 }],
      promoCode: 123,
    });
    assert.equal(nonString.status, 400);
    assert.match(nonString.body.error, /promoCode/i);

    const unsupported = await postEstimate({
      items: [{ price: 10, quantity: 1 }],
      promoCode: 'NOPE50',
    });
    assert.equal(unsupported.status, 400);
    assert.match(unsupported.body.error, /Unsupported promoCode/i);
  });

  it('returns 400 for malformed JSON or non-object body', async () => {
    const arrayBody = await postEstimate([{ price: 10, quantity: 1 }]);
    assert.equal(arrayBody.status, 400);
    assert.match(arrayBody.body.error, /object/i);

    const rawResponse = await fetch(`${baseUrl}/api/orders/estimate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"items": [',
    });
    assert.equal(rawResponse.status, 400);
    const rawBody = await rawResponse.json();
    assert.match(rawBody.error, /Invalid JSON/i);
  });
});
