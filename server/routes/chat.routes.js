const express = require('express');
const router = express.Router();
const pool = require('../config/db');
const model = require('../config/gemini');
const { z } = require('zod')

const chatResponseSchema = z.object({
    message: z.string().describe("Câu trả lời bằng lời cho khách hàng"),
    productIds: z.array(z.number()).describe("Danh sách id sản phẩm được gợi ý, để trống nếu không có sản phẩm phù hợp"),
})

// Giới hạn dữ liệu khách gửi lên: tin nhắn và lịch sử ngắn, chỉ giữ vài lượt gần nhất,
// để không ai gửi đoạn hội thoại dài (tốn token Gemini) hay dữ liệu sai làm lỗi 500
const MAX_MESSAGE = 1000;
const MAX_HISTORY = 10;
const chatRequestSchema = z.object({
    message: z.string().trim().min(1, 'Vui lòng nhập tin nhắn').max(MAX_MESSAGE, `Tin nhắn tối đa ${MAX_MESSAGE} ký tự`),
    history: z
        .array(
            z.object({
                sender: z.enum(['user', 'bot']),
                // Câu trả lời cũ của bot có thể dài hơn tin khách; quá dài thì cắt bớt chứ không từ chối
                text: z.string().transform((s) => s.slice(0, 2000)),
            })
        )
        .default([])
        .transform((h) => h.slice(-MAX_HISTORY)),
});

const buildSystemPrompt = require('../prompts/systemPrompt');
const shop = require('../config/shop');
const { searchProductIds } = require('../utils/productEmbeddings');
const structuredModel = model.withStructuredOutput(chatResponseSchema);

// Giá đưa vào prompt đã định dạng sẵn (105.840đ) để bot không đọc nguyên số thô "105840.00đ"
const formatVND = (n) => `${Number(n).toLocaleString('vi-VN')}đ`;

// Số sản phẩm lấy mô tả chi tiết theo câu hỏi (RAG)
const DETAIL_LIMIT = 8;

// Dòng gọn cho danh sách toàn bộ sản phẩm: id, tên, giá (theo phiên bản nếu có), tình trạng; không có mô tả
function catalogLine(p) {
    if (!p.variants) {
        const status = p.stock > 0 ? 'còn hàng' : 'hết hàng';
        return `- id ${p.id}: ${p.name} - ${formatVND(p.price)} (${status})`;
    }
    const opts = p.variants
        .map((v) => `${v.name}: ${formatVND(v.price)}${v.stock > 0 ? '' : ' (hết hàng)'}`)
        .join('; ');
    const status = p.variants.some((v) => v.stock > 0) ? 'còn hàng' : 'hết hàng';
    return `- id ${p.id}: ${p.name} - các phiên bản (${opts}) (${status})`;
}

// Mô tả chi tiết của các sản phẩm liên quan tới câu hỏi
const detailBlock = (p) =>
    `### id ${p.id}: ${p.name}\n${[p.short_description, p.description].filter(Boolean).join('\n')}`;

// Tìm sản phẩm liên quan theo câu hỏi hiện tại kèm 2 tin trước của khách, để câu nối tiếp
// như "còn loại dài hơn không" vẫn tìm đúng nhóm sản phẩm đang nói tới.
// Lỗi (API embedding, chưa có vector) thì bỏ qua phần chi tiết, bot vẫn trả lời theo danh sách gọn.
async function relatedProductIds(message, history) {
    const recentUser = history.filter((m) => m.sender === 'user').slice(-2).map((m) => m.text);
    try {
        return await searchProductIds([...recentUser, message].join('\n'), DETAIL_LIMIT);
    } catch (err) {
        console.error('Chat product search error:', err.message);
        return [];
    }
}

router.post('/', async (req, res) => {
    const parsed = chatRequestSchema.safeParse(req.body || {});
    if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Dữ liệu không hợp lệ' });
    }
    const { message, history } = parsed.data;

    try {
        // Chỉ sản phẩm đang bán (admin ẩn thì bot không gợi ý), kèm tồn kho để bot biết món nào hết hàng
        const result = await pool.query(
            `SELECT p.*,
                    (SELECT json_agg(json_build_object('name', v.name, 'price', v.price, 'stock', v.stock)
                                     ORDER BY v.sort_order, v.id)
                     FROM product_variants v WHERE v.product_id = p.id) AS variants
             FROM products p
             WHERE p.is_active
             ORDER BY p.id`
        );
        const catalog = result.rows.map(catalogLine).join('\n');

        const relatedIds = await relatedProductIds(message, history);
        const details = relatedIds
            .map((id) => result.rows.find((p) => p.id === id))
            .filter(Boolean)
            .map(detailBlock)
            .join('\n\n');

        const systemPrompt = buildSystemPrompt(catalog, details, { phone: shop.phone });

        const conversation = [
            ["system", systemPrompt],
            ...history.map(msg => [
                msg.sender === 'user' ? 'human' : 'ai',
                msg.text,
            ]),
            ["human", message]
        ]

        const response = await structuredModel.invoke(conversation);

        // Gửi kèm tên/giá/ảnh để frontend hiện tên sản phẩm thay vì chỉ có id
        const products = (response.productIds || [])
            .map((id) => result.rows.find((p) => p.id === id))
            .filter(Boolean)
            .map(({ id, name, price, image, variants }) => ({
                id,
                name,
                price: variants ? Math.min(...variants.map(v => Number(v.price))) : price,
                image,
            }));

        res.json({ ...response, products });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: 'Lỗi khi xử lý chatbot' });
    }
});

module.exports = router;