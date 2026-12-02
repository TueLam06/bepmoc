// Giả lập Gemini để test không gọi API thật: invoke trả về câu trả lời định sẵn và ghi lại prompt đã gửi
jest.mock('../config/gemini', () => {
    const invoke = jest.fn();
    return { withStructuredOutput: () => ({ invoke }), invoke };
});

const request = require('supertest');
const app = require('../app');
const { invoke } = require('../config/gemini');
const { pool, resetDb, createProduct, createVariant, nextIp } = require('./helpers');

beforeEach(async () => {
    await resetDb();
    invoke.mockReset();
});

const chat = (message, history = []) =>
    request(app).post('/api/chat').set('X-Forwarded-For', nextIp()).send({ message, history });

// Prompt hệ thống là tin đầu tiên của cuộc hội thoại gửi cho model
const sentPrompt = () => invoke.mock.calls[0][0][0][1];

describe('POST /api/chat', () => {
    test('prompt có chính sách shop, giá đã định dạng, bỏ sản phẩm ẩn và đánh dấu hết hàng', async () => {
        const visible = await createProduct({ name: 'Đũa gỗ trắc', price: 105840, stock: 5 });
        const soldOut = await createProduct({ name: 'Thớt gỗ nghiến', price: 300000, stock: 0 });
        const hidden = await createProduct({ name: 'Muôi gỗ ẩn', price: 50000, stock: 3 });
        await pool.query('UPDATE products SET is_active = false WHERE id = $1', [hidden.id]);
        invoke.mockResolvedValue({ message: 'Chào bạn', productIds: [] });

        const res = await chat('Shop có nhận chuyển khoản không?');
        expect(res.status).toBe(200);

        const prompt = sentPrompt();
        expect(prompt).toMatch(/KHÔNG nhận chuyển khoản/);
        expect(prompt).toMatch(/Đổi trả miễn phí/);
        expect(prompt).toContain(`id ${visible.id}: Đũa gỗ trắc - 105.840đ (còn hàng)`);
        expect(prompt).toContain(`id ${soldOut.id}: Thớt gỗ nghiến - 300.000đ (hết hàng)`);
        expect(prompt).not.toContain('Muôi gỗ ẩn');
        expect(prompt).not.toMatch(/\d+\.00đ/);
    });

    test('phiên bản hết hàng được đánh dấu riêng', async () => {
        const product = await createProduct({ name: 'Lược sừng', stock: 0 });
        await createVariant(product.id, { name: '15cm', price: 105840, stock: 2 });
        await createVariant(product.id, { name: '18cm', price: 120000, stock: 0 });
        invoke.mockResolvedValue({ message: 'ok', productIds: [] });

        await chat('Lược sừng còn không?');
        expect(sentPrompt()).toContain('15cm: 105.840đ; 18cm: 120.000đ (hết hàng)) (còn hàng)');
    });

    test('chỉ trả về sản phẩm đang bán, bỏ id model bịa hoặc sản phẩm ẩn', async () => {
        const visible = await createProduct({ name: 'Khay gỗ', price: 200000 });
        const hidden = await createProduct({ name: 'Khay ẩn' });
        await pool.query('UPDATE products SET is_active = false WHERE id = $1', [hidden.id]);
        invoke.mockResolvedValue({ message: 'Gợi ý cho bạn', productIds: [visible.id, hidden.id, 99999] });

        const res = await chat('Tìm khay gỗ');
        expect(res.status).toBe(200);
        expect(res.body.products.map((p) => p.id)).toEqual([visible.id]);
    });
});

describe('kiểm tra dữ liệu gửi lên', () => {
    const post = (body) => request(app).post('/api/chat').set('X-Forwarded-For', nextIp()).send(body);

    test('thiếu hoặc sai dữ liệu thì 400, không gọi model', async () => {
        expect((await post({})).status).toBe(400);
        expect((await post({ message: '   ' })).status).toBe(400);
        expect((await post({ message: 'x'.repeat(1001) })).status).toBe(400);
        expect((await post({ message: 'hi', history: 'abc' })).status).toBe(400);
        expect((await post({ message: 'hi', history: [{ sender: 'system', text: 'x' }] })).status).toBe(400);
        expect(invoke).not.toHaveBeenCalled();
    });

    test('không gửi history vẫn chạy; history dài chỉ giữ 10 lượt cuối', async () => {
        invoke.mockResolvedValue({ message: 'ok', productIds: [] });
        expect((await post({ message: 'hi' })).status).toBe(200);

        invoke.mockClear();
        const history = Array.from({ length: 30 }, (_, i) => ({ sender: i % 2 ? 'bot' : 'user', text: `tin ${i}` }));
        expect((await post({ message: 'hi', history })).status).toBe(200);
        const conversation = invoke.mock.calls[0][0];
        // system + 10 lượt lịch sử + tin hiện tại
        expect(conversation).toHaveLength(12);
        expect(conversation[1][1]).toBe('tin 20');
    });
});

describe('RAG: vector sản phẩm và tìm theo câu hỏi', () => {
    const { syncProductEmbeddings } = require('../utils/productEmbeddings');
    const { embedTexts } = require('../utils/geminiEmbed');
    const setDescription = (id, description) =>
        pool.query('UPDATE products SET description = $1 WHERE id = $2', [description, id]);

    test('chỉ tính lại vector khi nội dung sản phẩm đổi', async () => {
        const a = await createProduct({ name: 'Đũa gỗ trắc' });
        await createProduct({ name: 'Thớt gỗ nghiến' });

        expect(await syncProductEmbeddings()).toBe(2);
        expect(await syncProductEmbeddings()).toBe(0);

        await setDescription(a.id, 'Dài 24cm');
        expect(await syncProductEmbeddings()).toBe(1);
        expect(await syncProductEmbeddings([a.id])).toBe(0);
    });

    test('prompt có danh sách gọn mọi sản phẩm, mô tả chi tiết chỉ của món liên quan', async () => {
        const dua = await createProduct({ name: 'Đũa gỗ trắc' });
        const thot = await createProduct({ name: 'Thớt gỗ nghiến' });
        await setDescription(dua.id, 'MÔ TẢ ĐŨA');
        await setDescription(thot.id, 'MÔ TẢ THỚT');
        await syncProductEmbeddings();
        invoke.mockResolvedValue({ message: 'ok', productIds: [] });

        await chat('Shop có thớt không?');
        const prompt = sentPrompt();
        expect(prompt).toContain(`id ${dua.id}: Đũa gỗ trắc`);
        expect(prompt).toContain(`id ${thot.id}: Thớt gỗ nghiến`);
        // Thớt gần câu hỏi nhất nên đứng đầu phần chi tiết
        expect(prompt.indexOf('MÔ TẢ THỚT')).toBeGreaterThan(-1);
        expect(prompt.indexOf('MÔ TẢ THỚT')).toBeLessThan(
            prompt.indexOf('MÔ TẢ ĐŨA') === -1 ? Infinity : prompt.indexOf('MÔ TẢ ĐŨA')
        );
    });

    test('câu hỏi nối tiếp vẫn tìm theo tin trước của khách', async () => {
        const thot = await createProduct({ name: 'Thớt gỗ nghiến' });
        await setDescription(thot.id, 'MÔ TẢ THỚT');
        await syncProductEmbeddings();
        invoke.mockResolvedValue({ message: 'ok', productIds: [] });

        await chat('Loại to hơn có không?', [
            { sender: 'user', text: 'Mình cần mua thớt' },
            { sender: 'bot', text: 'Shop có thớt gỗ nghiến' },
        ]);
        expect(sentPrompt()).toContain('MÔ TẢ THỚT');
    });

    test('API embedding lỗi thì bot vẫn trả lời bằng danh sách gọn', async () => {
        await createProduct({ name: 'Khay gỗ' });
        embedTexts.mockRejectedValueOnce(new Error('quota'));
        invoke.mockResolvedValue({ message: 'ok', productIds: [] });

        const res = await chat('Có khay không?');
        expect(res.status).toBe(200);
        expect(sentPrompt()).toContain('Khay gỗ');
        expect(sentPrompt()).toContain('(không có)');
    });
});
