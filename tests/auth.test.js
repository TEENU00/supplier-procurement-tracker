const request = require('supertest');
const createApp = require('../src/app');
const { startMemoryMongo, stopMemoryMongo, clearCollections } = require('./setup/memoryMongo');
const { createSupplier } = require('./setup/factories');

jest.setTimeout(60000);
const app = createApp();

beforeAll(startMemoryMongo);
afterAll(stopMemoryMongo);
afterEach(clearCollections);

describe('auth', () => {
  test('registers an Admin and logs in', async () => {
    const register = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ada Admin', email: 'ada@example.com', password: 'password123', role: 'Admin' });
    expect(register.status).toBe(201);
    expect(register.body.token).toBeDefined();
    expect(register.body.user.passwordHash).toBeUndefined();

    const login = await request(app).post('/api/auth/login').send({ email: 'ada@example.com', password: 'password123' });
    expect(login.status).toBe(200);
    expect(login.body.user.role).toBe('Admin');
  });

  test('rejects login with a wrong password', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ name: 'Bob Buyer', email: 'bob@example.com', password: 'correct-horse', role: 'Buyer' });

    const res = await request(app).post('/api/auth/login').send({ email: 'bob@example.com', password: 'wrong' });
    expect(res.status).toBe(401);
  });

  test('a Supplier account must reference an existing supplier id', async () => {
    const missing = await request(app)
      .post('/api/auth/register')
      .send({ name: 'No Supplier', email: 'nosupplier@example.com', password: 'password123', role: 'Supplier' });
    expect(missing.status).toBe(400);

    const supplier = await createSupplier();
    const ok = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Sam Supplier', email: 'sam@example.com', password: 'password123', role: 'Supplier', supplier: supplier._id });
    expect(ok.status).toBe(201);
    expect(ok.body.user.supplier).toBe(supplier._id.toString());
  });

  test('rejects requests with no token and with a garbage token', async () => {
    const noToken = await request(app).get('/api/suppliers');
    expect(noToken.status).toBe(401);

    const badToken = await request(app).get('/api/suppliers').set('Authorization', 'Bearer not-a-real-token');
    expect(badToken.status).toBe(401);
  });
});
