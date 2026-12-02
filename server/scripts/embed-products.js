// Tính vector cho chatbot (RAG) cho các sản phẩm chưa có hoặc có nội dung đã đổi.
// Chạy: cd server && npm run embed
// Chỉ thêm/ghi đè bảng product_embeddings, không sửa sản phẩm. Muốn chạy trên production thì
// phải thêm cờ --production (npm run embed -- --production) để không chạy nhầm.
require('dotenv').config();
const pool = require('../config/db');
const { dbHost, assertNotProduction } = require('../db/guard');
const { syncProductEmbeddings } = require('../utils/productEmbeddings');

async function main() {
    const host = process.argv.includes('--production') ? dbHost() : assertNotProduction();
    console.log(`Database: ${host}`);

    // Bảng có thể chưa tồn tại nếu server chưa chạy lại sau khi thêm RAG
    await pool.query(`
        CREATE EXTENSION IF NOT EXISTS vector;
        CREATE TABLE IF NOT EXISTS product_embeddings (
            product_id INTEGER PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
            embedding vector(768) NOT NULL,
            content_hash VARCHAR(64) NOT NULL,
            updated_at TIMESTAMP NOT NULL DEFAULT now()
        );
    `);

    const started = Date.now();
    const count = await syncProductEmbeddings();
    const total = (await pool.query('SELECT COUNT(*)::int AS n FROM product_embeddings')).rows[0].n;
    console.log(`Đã tính lại ${count} sản phẩm (${((Date.now() - started) / 1000).toFixed(1)}s), tổng ${total} vector`);
}

main()
    .catch((err) => {
        console.error(err.message);
        process.exitCode = 1;
    })
    .finally(() => pool.end());
