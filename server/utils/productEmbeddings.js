// RAG cho chatbot: tính vector mô tả sản phẩm (lưu ở product_embeddings) và tìm sản phẩm gần nghĩa với câu hỏi.
const crypto = require('crypto');
const pool = require('../config/db');
const { embedTexts, EMBEDDING_MODEL, EMBEDDING_DIM } = require('./geminiEmbed');

const SAVE_BATCH = 20;

// pgvector nhận vector dạng chuỗi '[0.1,0.2,...]'
const toSql = (vector) => `[${vector.join(',')}]`;

// Nội dung đem đi tính vector: những gì khách có thể hỏi tới (tên, danh mục, phiên bản, mô tả)
function embeddingText(p) {
    return [
        p.name,
        p.category_name && `Danh mục: ${p.category_name}`,
        p.variant_names && `Phiên bản: ${p.variant_names}`,
        p.short_description,
        p.description,
    ]
        .filter(Boolean)
        .join('\n');
}

// Băm kèm tên model và số chiều: đổi model thì mọi vector được tính lại
const hashOf = (text) =>
    crypto.createHash('sha256').update(`${EMBEDDING_MODEL}:${EMBEDDING_DIM}\n${text}`).digest('hex');

// Tính lại vector cho các sản phẩm có nội dung đã đổi (hoặc chưa có vector).
// ids: chỉ xét các sản phẩm này; bỏ trống thì xét toàn bộ. Trả về số sản phẩm đã tính lại.
async function syncProductEmbeddings(ids = null) {
    const { rows } = await pool.query(
        `SELECT p.id, p.name, p.short_description, p.description, c.name AS category_name,
                (SELECT string_agg(v.name, ', ' ORDER BY v.sort_order, v.id)
                 FROM product_variants v WHERE v.product_id = p.id) AS variant_names,
                e.content_hash
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         LEFT JOIN product_embeddings e ON e.product_id = p.id
         WHERE $1::int[] IS NULL OR p.id = ANY($1::int[])`,
        [ids]
    );

    const stale = rows
        .map((p) => ({ id: p.id, text: embeddingText(p), oldHash: p.content_hash }))
        .map((p) => ({ ...p, hash: hashOf(p.text) }))
        .filter((p) => p.hash !== p.oldHash);
    if (stale.length === 0) return 0;

    // Tính và lưu từng lô: lỗi giữa chừng (hết hạn mức API) thì các lô trước vẫn được lưu, chạy lại chỉ tính phần còn thiếu
    for (let i = 0; i < stale.length; i += SAVE_BATCH) {
        const batch = stale.slice(i, i + SAVE_BATCH);
        const vectors = await embedTexts(batch.map((p) => p.text), 'RETRIEVAL_DOCUMENT');
        for (let j = 0; j < batch.length; j++) {
            await pool.query(
                `INSERT INTO product_embeddings (product_id, embedding, content_hash, updated_at)
                 VALUES ($1, $2, $3, now())
                 ON CONFLICT (product_id) DO UPDATE
                 SET embedding = EXCLUDED.embedding, content_hash = EXCLUDED.content_hash, updated_at = now()`,
                [batch[j].id, toSql(vectors[j]), batch[j].hash]
            );
        }
    }
    return stale.length;
}

// Gọi sau khi admin thêm/sửa sản phẩm: chạy nền, lỗi chỉ ghi log để không làm hỏng thao tác của admin
// (vector cũ hoặc thiếu chỉ làm chatbot tìm kém hơn, lần sửa sau hoặc `npm run embed` sẽ bù)
function syncProductEmbeddingsInBackground(ids) {
    syncProductEmbeddings(ids).catch((err) => console.error('Sync product embeddings error:', err.message));
}

// Tìm limit sản phẩm đang bán gần nghĩa nhất với câu hỏi (khoảng cách cosine), trả về id theo thứ tự gần → xa
async function searchProductIds(query, limit = 8) {
    const [vector] = await embedTexts([query], 'RETRIEVAL_QUERY');
    const { rows } = await pool.query(
        `SELECT e.product_id
         FROM product_embeddings e
         JOIN products p ON p.id = e.product_id
         WHERE p.is_active
         ORDER BY e.embedding <=> $1
         LIMIT $2`,
        [toSql(vector), limit]
    );
    return rows.map((r) => r.product_id);
}

module.exports = { syncProductEmbeddings, syncProductEmbeddingsInBackground, searchProductIds, embeddingText };
