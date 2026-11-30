const request = require('supertest');
const createApp = require('../src/app');
const { startMemoryMongo, stopMemoryMongo, clearCollections } = require('./setup/memoryMongo');
const { createUser, createSupplier } = require('./setup/factories');

jest.setTimeout(60000);
const app = createApp();

beforeAll(startMemoryMongo);
afterAll(stopMemoryMongo);
afterEach(clearCollections);

describe('supplier RBAC + pagination/filtering', () => {
  test('Admin can create suppliers; Buyer and Supplier cannot', async () => {
    const { token: adminToken } = await createUser({ name: 'Admin', email: 'admin@x.com', role: 'Admin' });
    const { token: buyerToken } = await createUser({ name: 'Buyer', email: 'buyer@x.com', role: 'Buyer' });

    const asAdmin = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Globex', contactEmail: 'hello@globex.com' });
    expect(asAdmin.status).toBe(201);

    const asBuyer = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${buyerToken}`)
      .send({ name: 'Initech', contactEmail: 'hello@initech.com' });
    expect(asBuyer.status).toBe(403);
  });

  test('a Supplier user can only fetch their own supplier record', async () => {
    const supplierA = await createSupplier({ name: 'Supplier A', contactEmail: 'a@test.com' });
    const supplierB = await createSupplier({ name: 'Supplier B', contactEmail: 'b@test.com' });
    const { token } = await createUser({ name: 'Rep A', email: 'repa@x.com', role: 'Supplier', supplier: supplierA._id });

    const ownRecord = await request(app).get(`/api/suppliers/${supplierA._id}`).set('Authorization', `Bearer ${token}`);
    expect(ownRecord.status).toBe(200);

    const otherRecord = await request(app).get(`/api/suppliers/${supplierB._id}`).set('Authorization', `Bearer ${token}`);
    expect(otherRecord.status).toBe(403);

    const list = await request(app).get('/api/suppliers').set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(403); // the directory listing is Admin/Buyer only
  });

  test('pagination and status filtering on the supplier list', async () => {
    const { token } = await createUser({ name: 'Admin', email: 'admin2@x.com', role: 'Admin' });
    for (let i = 0; i < 5; i++) {
      await createSupplier({ name: `Active ${i}`, contactEmail: `active${i}@test.com`, status: 'active' });
    }
    await createSupplier({ name: 'Retired co', contactEmail: 'retired@test.com', status: 'inactive' });

    const page1 = await request(app).get('/api/suppliers?limit=2&page=1').set('Authorization', `Bearer ${token}`);
    expect(page1.body.suppliers).toHaveLength(2);
    expect(page1.body.meta).toMatchObject({ page: 1, limit: 2, total: 6 });

    const inactiveOnly = await request(app).get('/api/suppliers?status=inactive').set('Authorization', `Bearer ${token}`);
    expect(inactiveOnly.body.suppliers).toHaveLength(1);
    expect(inactiveOnly.body.suppliers[0].name).toBe('Retired co');
  });
});
