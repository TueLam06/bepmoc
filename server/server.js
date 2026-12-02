require('dotenv').config();
const app = require('./app');

const PORT = process.env.PORT || 5000;
const pool = require('./config/db');

// Thêm cột email_verified nếu chưa có. Tài khoản cũ coi như đã xác thực, tài khoản mới mặc định chưa
// Phiên bản sản phẩm: sản phẩm có phiên bản thì giá/tồn kho lấy theo phiên bản, không thì dùng products.price/stock
// cart_items: 1 sản phẩm có thể nằm trong giỏ nhiều lần với các phiên bản khác nhau (variant_id NULL = sản phẩm không có phiên bản)
// order_items: lưu variant_name để đơn cũ vẫn hiển thị đúng khi phiên bản bị xoá
pool.query(`
    -- Bỏ dấu tiếng Việt khi tìm kiếm sản phẩm
    CREATE EXTENSION IF NOT EXISTS unaccent;

    ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT true;
    ALTER TABLE users ALTER COLUMN email_verified SET DEFAULT false;

    -- Mô tả ngắn (1 dòng thông số chính) hiện trên thẻ sản phẩm; description là thông số chi tiết dạng "Nhãn: giá trị" mỗi dòng
    ALTER TABLE products ADD COLUMN IF NOT EXISTS short_description VARCHAR(200);

    CREATE TABLE IF NOT EXISTS product_variants (
        id SERIAL PRIMARY KEY,
        product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        name VARCHAR(100) NOT NULL,
        price NUMERIC NOT NULL CHECK (price >= 0),
        stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT now(),
        UNIQUE (product_id, name)
    );

    ALTER TABLE cart_items ADD COLUMN IF NOT EXISTS variant_id INTEGER REFERENCES product_variants(id) ON DELETE CASCADE;
    ALTER TABLE cart_items DROP CONSTRAINT IF EXISTS cart_items_user_id_product_id_key;
    CREATE UNIQUE INDEX IF NOT EXISTS cart_items_user_product_variant_key
        ON cart_items (user_id, product_id, (COALESCE(variant_id, 0)));

    ALTER TABLE order_items ADD COLUMN IF NOT EXISTS variant_id INTEGER REFERENCES product_variants(id) ON DELETE SET NULL;
    ALTER TABLE order_items ADD COLUMN IF NOT EXISTS variant_name VARCHAR(100);

    -- Ảnh riêng của phiên bản (vd mỗi màu một ảnh), NULL thì dùng ảnh sản phẩm
    ALTER TABLE product_variants ADD COLUMN IF NOT EXISTS image TEXT;

    -- Email nhận thông báo đơn hàng, đơn cũ để NULL
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS email VARCHAR(255);

    -- Thông tin giao hàng lưu ở hồ sơ để tự điền form đặt hàng (địa chỉ tách 3 phần như form)
    ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(20);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS city VARCHAR(100);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS ward VARCHAR(100);
    ALTER TABLE users ADD COLUMN IF NOT EXISTS street VARCHAR(150);

    -- Mã hàng của shop và giá gốc (hiện giá gạch ngang), cho cả sản phẩm và phiên bản
    ALTER TABLE products ADD COLUMN IF NOT EXISTS sku VARCHAR(50);
    ALTER TABLE products ADD COLUMN IF NOT EXISTS original_price NUMERIC(10, 2);
    CREATE UNIQUE INDEX IF NOT EXISTS products_sku_key ON products (sku);
    ALTER TABLE product_variants ADD COLUMN IF NOT EXISTS sku VARCHAR(50);
    ALTER TABLE product_variants ADD COLUMN IF NOT EXISTS original_price NUMERIC(10, 2);
    CREATE UNIQUE INDEX IF NOT EXISTS product_variants_sku_key ON product_variants (sku);

    -- Thứ tự danh mục theo cách shop sắp
    ALTER TABLE categories ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

    -- Giao COD qua ViettelPost: phí ship shop báo khi xác nhận (NULL = chưa báo) và mã vận đơn
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_fee NUMERIC(12, 2) CHECK (shipping_fee >= 0);
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_code VARCHAR(30);
    CREATE UNIQUE INDEX IF NOT EXISTS orders_tracking_code_key ON orders (tracking_code);
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMP;

    -- Vector mô tả sản phẩm cho chatbot (RAG), xem db/schema.sql
    CREATE EXTENSION IF NOT EXISTS vector;
    CREATE TABLE IF NOT EXISTS product_embeddings (
        product_id INTEGER PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
        embedding vector(768) NOT NULL,
        content_hash VARCHAR(64) NOT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT now()
    );
`)
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Server đang chạy tại http://localhost:${PORT}`);
            // In host DB để biết đang chạy trên branch dev hay production
            console.log(`Database: ${new URL(process.env.DATABASE_URL).hostname}`);
        });
    })
    .catch((err) => {
        console.error('Migrate DB lỗi:', err);
        process.exit(1);
    });
