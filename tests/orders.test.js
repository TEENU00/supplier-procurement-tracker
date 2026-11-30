jest.mock('../src/services/s3', () => ({
  uploadInvoice: jest.fn().mockResolvedValue({ key: 'invoices/fake/fake.pdf', url: 'https://example-bucket.s3.amazonaws.com/invoices/fake/fake.pdf' }),
}));

const request = require('supertest');
const createApp = require('../src/app');
const { startMemoryMongo, stopMemoryMongo, clearCollections } = require('./setup/memoryMongo');
const { createUser, createSupplier } = require('./setup/factories');

jest.setTimeout(60000);
const app = createApp();

beforeAll(startMemoryMongo);
afterAll(stopMemoryMongo);
afterEach(clearCollections);

async function setupActors() {
  const supplier = await createSupplier();
  const admin = await createUser({ name: 'Admin', email: 'admin@x.com', role: 'Admin' });
  const buyer = await createUser({ name: 'Buyer', email: 'buyer@x.com', role: 'Buyer' });
  const supplierUser = await createUser({ name: 'Supplier Rep', email: 'rep@x.com', role: 'Supplier', supplier: supplier._id });
  const otherSupplier = await createSupplier({ name: 'Other Co', contactEmail: 'other@test.com' });
  const otherSupplierUser = await createUser({ name: 'Other Rep', email: 'other-rep@x.com', role: 'Supplier', supplier: otherSupplier._id });
  return { supplier, admin, buyer, supplierUser, otherSupplier, otherSupplierUser };
}

async function createOrder(app, buyerToken, supplierId, overrides = {}) {
  const res = await request(app)
    .post('/api/orders')
    .set('Authorization', `Bearer ${buyerToken}`)
    .send({
      supplier: supplierId,
      items: [{ description: 'Widgets', quantity: 10, unitPrice: 2.5 }],
      ...overrides,
    });
  return res;
}

describe('purchase orders: creation, totals, and visibility', () => {
  test('Buyer creates an order; totalAmount is computed server-side', async () => {
    const { supplier, buyer } = await setupActors();
    const res = await createOrder(app, buyer.token, supplier._id);

    expect(res.status).toBe(201);
    expect(res.body.totalAmount).toBe(25); // 10 * 2.5
    expect(res.body.status).toBe('Pending');
    expect(res.body.orderNumber).toMatch(/^PO-/);
  });

  test('a Supplier cannot create orders', async () => {
    const { supplier, supplierUser } = await setupActors();
    const res = await createOrder(app, supplierUser.token, supplier._id);
    expect(res.status).toBe(403);
  });

  test('a Supplier only sees their own orders in the list, regardless of query params', async () => {
    const { supplier, buyer, supplierUser, otherSupplier } = await setupActors();
    await createOrder(app, buyer.token, supplier._id);
    await createOrder(app, buyer.token, otherSupplier._id);

    const res = await request(app)
      .get(`/api/orders?supplier=${otherSupplier._id}`) // attempt to peek at another supplier's orders
      .set('Authorization', `Bearer ${supplierUser.token}`);

    expect(res.status).toBe(200);
    expect(res.body.orders).toHaveLength(1);
    expect(res.body.orders[0].supplier._id).toBe(supplier._id.toString());
  });

  test('Admin/Buyer can filter the order list by status and supplier', async () => {
    const { supplier, buyer, otherSupplier } = await setupActors();
    await createOrder(app, buyer.token, supplier._id);
    await createOrder(app, buyer.token, otherSupplier._id);

    const filtered = await request(app)
      .get(`/api/orders?supplier=${supplier._id}`)
      .set('Authorization', `Bearer ${buyer.token}`);
    expect(filtered.body.orders).toHaveLength(1);
    expect(filtered.body.meta.total).toBe(1);
  });
});

describe('purchase order status workflow', () => {
  test('full happy path: Pending -> Approved -> Shipped (by supplier) -> Delivered', async () => {
    const { supplier, admin, buyer, supplierUser } = await setupActors();
    const created = await createOrder(app, buyer.token, supplier._id);
    const base = `/api/orders/${created.body._id}/status`;

    const approved = await request(app).patch(base).set('Authorization', `Bearer ${buyer.token}`).send({ status: 'Approved' });
    expect(approved.status).toBe(200);
    expect(approved.body.status).toBe('Approved');

    // Buyer cannot mark it Shipped — only the supplier (or Admin) can
    const buyerShips = await request(app).patch(base).set('Authorization', `Bearer ${buyer.token}`).send({ status: 'Shipped' });
    expect(buyerShips.status).toBe(409);

    const shipped = await request(app).patch(base).set('Authorization', `Bearer ${supplierUser.token}`).send({ status: 'Shipped' });
    expect(shipped.status).toBe(200);
    expect(shipped.body.status).toBe('Shipped');

    const delivered = await request(app).patch(base).set('Authorization', `Bearer ${admin.token}`).send({ status: 'Delivered' });
    expect(delivered.status).toBe(200);
    expect(delivered.body.status).toBe('Delivered');
  });

  test('a different supplier cannot ship someone else\'s order', async () => {
    const { supplier, buyer, otherSupplierUser } = await setupActors();
    const created = await createOrder(app, buyer.token, supplier._id);
    await request(app)
      .patch(`/api/orders/${created.body._id}/status`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ status: 'Approved' });

    const res = await request(app)
      .patch(`/api/orders/${created.body._id}/status`)
      .set('Authorization', `Bearer ${otherSupplierUser.token}`)
      .send({ status: 'Shipped' });

    expect(res.status).toBe(403);
  });

  test('cannot skip straight from Pending to Delivered', async () => {
    const { supplier, buyer } = await setupActors();
    const created = await createOrder(app, buyer.token, supplier._id);

    const res = await request(app)
      .patch(`/api/orders/${created.body._id}/status`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ status: 'Delivered' });

    expect(res.status).toBe(409);
  });

  test('editing is blocked once an order has left Pending', async () => {
    const { supplier, buyer } = await setupActors();
    const created = await createOrder(app, buyer.token, supplier._id);
    await request(app)
      .patch(`/api/orders/${created.body._id}/status`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ status: 'Approved' });

    const res = await request(app)
      .put(`/api/orders/${created.body._id}`)
      .set('Authorization', `Bearer ${buyer.token}`)
      .send({ items: [{ description: 'Changed', quantity: 1, unitPrice: 1 }] });

    expect(res.status).toBe(409);
  });
});

describe('invoice upload', () => {
  test('the owning supplier can attach an invoice; another supplier cannot', async () => {
    const { supplier, buyer, supplierUser, otherSupplierUser } = await setupActors();
    const created = await createOrder(app, buyer.token, supplier._id);
    const url = `/api/orders/${created.body._id}/invoice`;

    const forbidden = await request(app)
      .post(url)
      .set('Authorization', `Bearer ${otherSupplierUser.token}`)
      .attach('invoice', Buffer.from('%PDF-1.4 fake'), 'invoice.pdf');
    expect(forbidden.status).toBe(403);

    const ok = await request(app)
      .post(url)
      .set('Authorization', `Bearer ${supplierUser.token}`)
      .attach('invoice', Buffer.from('%PDF-1.4 fake'), 'invoice.pdf');
    expect(ok.status).toBe(200);
    expect(ok.body.invoiceUrl).toMatch(/^https:\/\//);
  });
});
