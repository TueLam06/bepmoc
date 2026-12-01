const request = require('supertest');
const app = require('../app');
const { pool, resetDb, createUser } = require('./helpers');

beforeEach(resetDb);

const patchRole = (id, role, token) =>
    request(app)
        .patch(`/api/users/${id}/role`)
        .set('Authorization', `Bearer ${token}`)
        .send({ role });

describe('GET /api/users', () => {
    test('trả về số đơn của từng user, đơn khách vãng lai không tính', async () => {
        const admin = await createUser({ role: 'admin' });
        const customer = await createUser();
        const insertOrder = (userId) =>
            pool.query(
                `INSERT INTO orders (user_id, customer_name, phone, address, total)
                 VALUES ($1, 'Khách', '0912345678', 'Hà Nội', 100000)`,
                [userId]
            );
        await insertOrder(customer.user.id);
        await insertOrder(customer.user.id);
        await insertOrder(null);

        const res = await request(app).get('/api/users').set('Authorization', `Bearer ${admin.token}`);
        expect(res.status).toBe(200);
        const byId = Object.fromEntries(res.body.map((u) => [u.id, u]));
        expect(byId[customer.user.id].order_count).toBe(2);
        expect(byId[admin.user.id].order_count).toBe(0);
        expect(byId[customer.user.id]).toHaveProperty('email_verified', true);
    });
});

describe('PATCH /api/users/:id/role', () => {
    test('admin nâng khách lên admin rồi hạ lại', async () => {
        const admin = await createUser({ role: 'admin' });
        const customer = await createUser();

        let res = await patchRole(customer.user.id, 'admin', admin.token);
        expect(res.status).toBe(200);
        expect(res.body.user.role).toBe('admin');

        res = await patchRole(customer.user.id, 'customer', admin.token);
        expect(res.status).toBe(200);
        const row = await pool.query('SELECT role FROM users WHERE id = $1', [customer.user.id]);
        expect(row.rows[0].role).toBe('customer');
    });

    test('không tự hạ quyền chính mình', async () => {
        const admin = await createUser({ role: 'admin' });
        const res = await patchRole(admin.user.id, 'customer', admin.token);
        expect(res.status).toBe(400);
        expect(res.body.error).toMatch(/chính mình/);
    });

    test('role sai, id sai, user không tồn tại', async () => {
        const admin = await createUser({ role: 'admin' });
        const customer = await createUser();

        expect((await patchRole(customer.user.id, 'superadmin', admin.token)).status).toBe(400);
        expect((await patchRole('abc', 'admin', admin.token)).status).toBe(400);
        expect((await patchRole(999999, 'admin', admin.token)).status).toBe(404);
    });

    test('khách hàng không đổi được role', async () => {
        const customer = await createUser();
        const res = await patchRole(customer.user.id, 'admin', customer.token);
        expect(res.status).toBe(403);
    });
});
