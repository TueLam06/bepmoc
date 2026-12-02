const express = require("express");
const router = express.Router();
const pool = require("../config/db");
const { verifyToken, optionalAuth } = require("../middleware/auth.middleware");
const { restoreStock } = require("../utils/orderStock");
const { trackLimiter, orderLimiter } = require("../middleware/rateLimit.middleware");
const { sendOrderConfirmationEmail, sendNewOrderAdminEmail } = require("../utils/mailer");
const { buildOrderDocument, getOrderDocumentData } = require("../utils/orderDocument");
const { orderDocCode, parseOrderCode } = require("../utils/orderCode");

async function notifyAdminsNewOrder(orderId) {
    const admins = await pool.query("SELECT email FROM users WHERE role = 'admin'");
    if (admins.rows.length === 0) return;
    const { order, items } = await getOrderDocumentData(pool, orderId);
    const content = await buildOrderDocument(order, items);
    await sendNewOrderAdminEmail(
        admins.rows.map((r) => r.email),
        order,
        items,
        { name: `${orderDocCode(order)}.xlsx`, content }
    );
}

// Chuẩn hoá SĐT để so sánh: bỏ ký tự không phải số, +84/84 -> 0
function normalizePhone(phone) {
    const digits = String(phone || "").replace(/\D/g, "");
    return digits.startsWith("84") ? "0" + digits.slice(2) : digits;
}

const { PROVINCES } = require("../data/provinces");
const MAX_QTY_PER_ITEM = 20;

// POST /api/orders - tạo đơn (khách vãng lai gửi kèm cart, người đã đăng nhập lấy từ giỏ hàng trên server)
router.post("/", optionalAuth, orderLimiter, async (req, res) => {
    const customer_name = String(req.body.customer_name || "").trim();
    const address = String(req.body.address || "").trim();
    // Chuẩn hoá SĐT: bỏ khoảng trắng/dấu chấm/gạch, +84 -> 0
    const phone = String(req.body.phone || "").replace(/[\s.-]/g, "").replace(/^\+84/, "0");
    const email = String(req.body.email || "").trim().toLowerCase();

    if (!customer_name || !phone || !address || !email) {
        return res.status(400).json({ message: "Thiếu customer_name/phone/address/email" });
    }
    if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return res.status(400).json({ message: "Email không hợp lệ" });
    }
    if (customer_name.length < 2 || customer_name.length > 50) {
        return res.status(400).json({ message: "Họ tên dài từ 2 đến 50 ký tự" });
    }
    if (!/^0(3|5|7|8|9)\d{8}$/.test(phone)) {
        return res.status(400).json({ message: "Số điện thoại không hợp lệ" });
    }
    // Địa chỉ dạng "số nhà, phường/xã, tỉnh/thành": phần cuối phải là 1 trong 34 tỉnh/thành
    if (address.length > 300 || !PROVINCES.some((city) => address.endsWith(`, ${city}`))) {
        return res.status(400).json({ message: "Địa chỉ không hợp lệ (thiếu tỉnh/thành phố)" });
    }

    const client = await pool.connect();
    try {
        let items = [];

        if (req.user) {
            const cartRes = await client.query(
                "SELECT product_id, variant_id, quantity FROM cart_items WHERE user_id = $1",
                [req.user.id]
            );
            items = cartRes.rows;
            if (items.length === 0) {
                return res.status(400).json({ message: "Giỏ hàng trống" });
            }
        } else {
            const cart = req.body.cart;
            if (!Array.isArray(cart) || cart.length === 0) {
                return res.status(400).json({ message: "Thiếu cart cho khách vãng lai" });
            }
            items = cart.map((i) => ({ product_id: i.id, variant_id: i.variant_id ?? null, quantity: i.quantity }));
        }

        if (items.length > 50) {
            return res.status(400).json({ message: "Giỏ hàng có quá nhiều sản phẩm" });
        }
        // Chặn số lượng âm/thập phân/quá lớn (số âm sẽ làm tăng tồn kho và giảm tổng tiền)
        if (items.some((i) => !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > MAX_QTY_PER_ITEM)) {
            return res.status(400).json({ message: `Số lượng mỗi sản phẩm phải từ 1 đến ${MAX_QTY_PER_ITEM}` });
        }

        await client.query("BEGIN");

        let total = 0;
        const orderItemsData = [];

        for (const item of items) {
            const pRes = await client.query(
                "SELECT id, name, price, stock FROM products WHERE id = $1 FOR UPDATE",
                [item.product_id]
            );
            if (pRes.rows.length === 0) {
                throw { status: 404, message: `Sản phẩm id ${item.product_id} không tồn tại` };
            }
            const product = pRes.rows[0];

            // Sản phẩm có phiên bản thì giá/tồn kho lấy theo phiên bản (khoá luôn dòng phiên bản)
            const vCountRes = await client.query(
                "SELECT COUNT(*)::int AS n FROM product_variants WHERE product_id = $1",
                [product.id]
            );
            let variant = null;
            if (vCountRes.rows[0].n > 0) {
                if (!Number.isInteger(item.variant_id)) {
                    throw { status: 400, message: `Vui lòng chọn phiên bản cho sản phẩm "${product.name}"` };
                }
                const vRes = await client.query(
                    "SELECT id, name, price, stock FROM product_variants WHERE id = $1 AND product_id = $2 FOR UPDATE",
                    [item.variant_id, product.id]
                );
                if (vRes.rows.length === 0) {
                    throw { status: 404, message: `Phiên bản của sản phẩm "${product.name}" không tồn tại` };
                }
                variant = vRes.rows[0];
            } else if (item.variant_id !== null && item.variant_id !== undefined) {
                throw { status: 400, message: `Sản phẩm "${product.name}" không có phiên bản` };
            }

            const unit = variant || product;
            const label = variant ? `${product.name} (${variant.name})` : product.name;
            if (unit.stock < item.quantity) {
                throw {
                    status: 400,
                    message: `Sản phẩm "${label}" không đủ tồn kho (còn ${unit.stock}, cần ${item.quantity})`,
                };
            }
            total += Number(unit.price) * item.quantity;
            orderItemsData.push({
                product_id: product.id,
                variant_id: variant ? variant.id : null,
                variant_name: variant ? variant.name : null,
                name: product.name,
                price: unit.price,
                quantity: item.quantity,
            });
        }

        const orderRes = await client.query(
            `INSERT INTO orders (customer_name, phone, address, total, user_id, email)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, created_at`,
            [customer_name, phone, address, total, req.user ? req.user.id : null, email]
        );
        const { id: orderId, created_at } = orderRes.rows[0];
        const orderCode = orderDocCode({ id: orderId, created_at });

        for (const oi of orderItemsData) {
            await client.query(
                `INSERT INTO order_items (order_id, product_id, variant_id, variant_name, quantity, price_at_purchase, product_name)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
                [orderId, oi.product_id, oi.variant_id, oi.variant_name, oi.quantity, oi.price, oi.name]
            );
            if (oi.variant_id) {
                await client.query("UPDATE product_variants SET stock = stock - $1 WHERE id = $2", [
                    oi.quantity,
                    oi.variant_id,
                ]);
            } else {
                await client.query("UPDATE products SET stock = stock - $1 WHERE id = $2", [
                    oi.quantity,
                    oi.product_id,
                ]);
            }
        }

        if (req.user) {
            await client.query("DELETE FROM cart_items WHERE user_id = $1", [req.user.id]);
        }

        await client.query("COMMIT");

        // Gửi mail sau khi commit và không chờ: mail lỗi thì đơn vẫn thành công
        sendOrderConfirmationEmail(
            { id: orderId, created_at, customer_name, phone, address, total, email, user_id: req.user ? req.user.id : null },
            orderItemsData
        ).catch((mailErr) => console.error("Send order confirmation email error:", mailErr));
        notifyAdminsNewOrder(orderId).catch((mailErr) => console.error("Send new order admin email error:", mailErr));

        return res.status(201).json({ message: "Đặt hàng thành công", orderId, orderCode, total });
    } catch (err) {
        await client.query("ROLLBACK");
        console.error("POST /api/orders error:", err);
        if (err.status) return res.status(err.status).json({ message: err.message });
        return res.status(500).json({ message: "Lỗi server khi tạo đơn hàng" });
    } finally {
        client.release();
    }
});

// POST /api/orders/track - khách (kể cả không đăng nhập) tra đơn bằng mã đơn + SĐT
// body: { orderId, phone } — orderId là mã DH2026000123 (hoặc id trần của mail cũ); POST để SĐT không nằm trên URL/log
router.post("/track", trackLimiter, async (req, res) => {
    const { orderId, phone } = req.body;
    const parsed = parseOrderCode(orderId);

    if (!parsed || !phone) {
        return res.status(400).json({ error: "Vui lòng nhập mã đơn và số điện thoại" });
    }
    const { id } = parsed;

    try {
        const orderResult = await pool.query("SELECT * FROM orders WHERE id = $1", [id]);
        const order = orderResult.rows[0];
        // Mã đầy đủ thì năm trong mã phải khớp năm đặt đơn
        const codeMismatch = order && parsed.code && orderDocCode(order) !== parsed.code;
        // Sai mã hay sai SĐT đều trả chung 1 lỗi để không lộ đơn nào tồn tại
        if (!order || codeMismatch || normalizePhone(order.phone) !== normalizePhone(phone)) {
            return res.status(404).json({ error: "Không tìm thấy đơn hàng khớp với thông tin đã nhập" });
        }

        const itemsResult = await pool.query(
            `SELECT oi.id, oi.product_id, oi.product_name, oi.variant_name, oi.quantity, oi.price_at_purchase,
                    COALESCE(v.image, p.image) AS image, p.is_active AS product_is_active
             FROM order_items oi
             LEFT JOIN products p ON oi.product_id = p.id
             LEFT JOIN product_variants v ON v.id = oi.variant_id
             WHERE oi.order_id = $1
             ORDER BY oi.id`,
            [id]
        );

        const { user_id, ...publicOrder } = order;
        res.json({ ...publicOrder, items: itemsResult.rows });
    } catch (err) {
        console.error("POST /orders/track error:", err);
        res.status(500).json({ error: "Lỗi server" });
    }
});

// GET /api/orders/my - lịch sử mua hàng của user đang đăng nhập
// Mỗi đơn kèm danh sách sản phẩm (items) để hiển thị luôn trên trang lịch sử
router.get("/my", verifyToken, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT o.id, o.customer_name, o.phone, o.address, o.total, o.status, o.created_at,
                    o.shipping_fee, o.tracking_code,
                    COALESCE(
                        json_agg(
                            json_build_object(
                                'id', oi.id,
                                'product_id', oi.product_id,
                                'product_name', oi.product_name,
                                'variant_name', oi.variant_name,
                                'quantity', oi.quantity,
                                'price_at_purchase', oi.price_at_purchase,
                                'image', COALESCE(v.image, p.image)
                            ) ORDER BY oi.id
                        ) FILTER (WHERE oi.id IS NOT NULL),
                        '[]'
                    ) AS items
             FROM orders o
             LEFT JOIN order_items oi ON oi.order_id = o.id
             LEFT JOIN products p ON p.id = oi.product_id
             LEFT JOIN product_variants v ON v.id = oi.variant_id
             WHERE o.user_id = $1
             GROUP BY o.id
             ORDER BY o.created_at DESC`,
            [req.user.id]
        );
        res.json(result.rows);
    } catch (err) {
        console.error("GET /orders/my error:", err);
        res.status(500).json({ error: "Lỗi server khi lấy lịch sử đơn hàng" });
    }
});

// GET /api/orders/my/:id - chi tiết 1 đơn, chỉ xem được đơn của chính mình
router.get("/my/:id", verifyToken, async (req, res) => {
    const { id } = req.params;
    try {
        const orderResult = await pool.query(
            "SELECT * FROM orders WHERE id = $1 AND user_id = $2",
            [id, req.user.id]
        );
        if (orderResult.rows.length === 0) {
            return res.status(404).json({ error: "Không tìm thấy đơn hàng" });
        }

        const itemsResult = await pool.query(
            `SELECT oi.id, oi.product_id, oi.product_name, oi.variant_name, oi.quantity, oi.price_at_purchase,
                    COALESCE(v.image, p.image) AS image, p.is_active AS product_is_active
             FROM order_items oi
             LEFT JOIN products p ON oi.product_id = p.id
             LEFT JOIN product_variants v ON v.id = oi.variant_id
             WHERE oi.order_id = $1
             ORDER BY oi.id`,
            [id]
        );

        res.json({ ...orderResult.rows[0], items: itemsResult.rows });
    } catch (err) {
        console.error("GET /orders/my/:id error:", err);
        res.status(500).json({ error: "Lỗi server" });
    }
});

// PATCH /api/orders/my/:id/cancel - user tự huỷ đơn của mình
// Chỉ huỷ được khi đơn còn "pending"; huỷ xong thì trả lại tồn kho
router.patch("/my/:id/cancel", verifyToken, async (req, res) => {
    const { id } = req.params;
    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        const orderResult = await client.query(
            "SELECT id, status FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE",
            [id, req.user.id]
        );
        if (orderResult.rows.length === 0) {
            await client.query("ROLLBACK");
            return res.status(404).json({ error: "Không tìm thấy đơn hàng" });
        }
        if (orderResult.rows[0].status !== "pending") {
            await client.query("ROLLBACK");
            return res.status(400).json({ error: "Chỉ huỷ được đơn đang chờ xác nhận" });
        }

        await restoreStock(client, id);

        const updated = await client.query(
            "UPDATE orders SET status = 'cancelled' WHERE id = $1 RETURNING *",
            [id]
        );

        await client.query("COMMIT");
        res.json(updated.rows[0]);
    } catch (err) {
        await client.query("ROLLBACK");
        console.error("PATCH /orders/my/:id/cancel error:", err);
        res.status(500).json({ error: "Lỗi server khi huỷ đơn hàng" });
    } finally {
        client.release();
    }
});

module.exports = router;
