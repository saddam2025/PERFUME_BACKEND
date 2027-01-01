const test = require('node:test');
const assert = require('node:assert/strict');
const { IncomingMessage, ServerResponse } = require('node:http');
const { PassThrough } = require('node:stream');
const Product = require('../models/Product');
const Order = require('../models/Order');
const Promotion = require('../models/Promotion');
const app = require('../app');
const controller = require('../controllers/productController');

// Exercise Express routing without opening a client network connection.
function localRequest(app, path) {
  return new Promise((resolve, reject) => {
    const socket = new PassThrough();
    socket.remoteAddress = '127.0.0.1';
    const chunks = [];
    socket.on('data', (chunk) => chunks.push(chunk));
    const req = new IncomingMessage(socket);
    req.method = 'GET';
    req.url = path;
    req.headers = { host: 'localhost' };
    const res = new ServerResponse(req);
    res.assignSocket(socket);
    res.on('error', reject);
    res.on('finish', () => {
      const raw = Buffer.concat(chunks).toString();
      const body = raw.slice(raw.indexOf('\r\n\r\n') + 4);
      socket.destroy();
      try { resolve({ status: res.statusCode, body: JSON.parse(body) }); }
      catch (error) { reject(error); }
    });
    app(req, res);
  });
}

// Reference implementation of the previous home-section ordering.
function oldSections(products, sales) {
  const byId = new Map(sales.map((entry) => [String(entry._id), entry]));
  const newest = [...products].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const quantity = (p) => byId.get(String(p._id))?.quantity || 0;
  const rank = (a, b) => quantity(b) - quantity(a) || new Date(b.createdAt) - new Date(a.createdAt);
  const discounted = (p) => Boolean(p.hasActivePromotion || (p.variants || []).some((v) => Number(v.compareAtPrice) > Number(v.price)));
  const popular = [...newest].sort(rank);
  const sale = [...newest].filter(discounted).sort(rank);
  const best = [];
  const add = (source, limit) => {
    for (const p of source) {
      if (best.length >= limit) break;
      if (!best.some((entry) => String(entry._id) === String(p._id))) best.push(p);
    }
  };
  add(popular, 4);
  add(sale, 8);
  add(popular, 8);
  const ids = new Set(best.map((p) => String(p._id)));
  return { bestSellers: best, newArrivals: newest.filter((p) => !ids.has(String(p._id))).slice(0, 8) };
}

test('home sections with isolated model mocks and local HTTP server', async (t) => {
  const products = Array.from({ length: 18 }, (_, i) => ({
    _id: String(i), createdAt: new Date(Date.UTC(2025, 0, 20 - i)).toISOString(),
    variants: [{ price: 100, compareAtPrice: i % 3 === 0 ? 120 : null, stock: 10 }],
    hasActivePromotion: false, promotions: [], promotionHint: null,
  }));
  const sales = products.map((p, i) => ({ _id: p._id, quantity: (i * 7) % 9 }));
  let finds = 0, aggregates = 0, promotions = 0, fail = false;
  t.mock.method(Product, 'find', () => ({ sort: async () => { finds++; return products; } }));
  t.mock.method(Order, 'aggregate', async () => {
    aggregates++;
    if (fail) throw new Error('mock query failure');
    return sales;
  });
  t.mock.method(Promotion, 'find', () => ({ sort: async () => { promotions++; return []; } }));
  let now = 1000000;
  t.mock.method(Date, 'now', () => now);
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  assert.ok(server.listening);
  const invoke = async (handler, req = {}) => {
    const result = { status: 200 };
    const res = {
      status(code) { result.status = code; return this; },
      json(body) { result.body = body; return this; },
    };
    await handler(req, res);
    return result;
  };
  const home = () => invoke(controller.getHomeSections);
  const responses = await Promise.all(Array.from({ length: 50 }, home));
  for (const response of responses) {
    assert.equal(response.status, 200);
    assert.deepEqual(response.body, JSON.parse(JSON.stringify({ status: 'success', data: oldSections(products, sales) })));
  }
  assert.deepEqual([finds, aggregates, promotions], [1, 1, 1]);
  t.diagnostic('50 concurrent requests: one product query, one sales aggregation, one promotion query');
  now += 119999;
  assert.equal((await home()).status, 200);
  assert.deepEqual([finds, aggregates, promotions], [1, 1, 1]);
  now += 1;
  assert.equal((await home()).status, 200);
  assert.deepEqual([finds, aggregates, promotions], [2, 2, 2]);
  t.diagnostic('119999 ms cached; 120000 ms refreshed');
  now += 120000;
  fail = true;
  const failed = await home();
  assert.ok(failed.status >= 500);
  fail = false;
  assert.equal((await home()).status, 200);
  assert.deepEqual([finds, aggregates, promotions], [4, 4, 3]);
  t.diagnostic('failed query retried successfully');
  const suggest = await invoke(controller.suggestProducts, { query: { q: '' } });
  assert.equal(suggest.status, 200);
  assert.deepEqual(suggest.body, []);
  const root = await localRequest(app, '/');
  assert.equal(root.status, 200);
  const routedSuggest = await localRequest(app, '/api/products/suggest?q=');
  assert.equal(routedSuggest.status, 200);
  assert.deepEqual(routedSuggest.body, []);
  const routedHome = await localRequest(app, '/api/products/home-sections');
  assert.equal(routedHome.status, 200);
  assert.deepEqual(routedHome.body, JSON.parse(JSON.stringify({ status: 'success', data: oldSections(products, sales) })));
  assert.deepEqual([finds, aggregates, promotions], [4, 4, 3]);
  t.diagnostic('Express app listened; simulated HTTP root, suggest and home routes returned 200');
});
