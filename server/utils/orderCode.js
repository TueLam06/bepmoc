// Mã đơn hàng hiện cho cả khách và shop: DH + năm đặt + id đơn 6 số, VD đơn id 123 năm 2026 -> DH2026000123
// Client có hàm giống hệt ở client/src/utils/orderCode.js, sửa thì sửa cả hai
function orderDocCode(order) {
    const year = new Date(order.created_at).toLocaleString('en-US', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
    });
    return `DH${year}${String(order.id).padStart(6, '0')}`;
}

// Đọc mã khách nhập khi tra đơn. Nhận mã đầy đủ "DH2026000123" (không phân biệt hoa thường, bỏ khoảng trắng)
// và cả id trần "123" / "#123" cho mail cũ trước khi đổi sang mã DH.
// Trả { id, code } (code = mã đầy đủ đã chuẩn hoá, null nếu khách nhập id trần) hoặc null nếu không đọc được.
// id lớn hơn kiểu INTEGER của Postgres thì truy vấn lỗi 500, coi như mã không hợp lệ
const MAX_ID = 2147483647;
const validId = (id) => Number.isInteger(id) && id > 0 && id <= MAX_ID;

function parseOrderCode(input) {
    const s = String(input || '').replace(/\s+/g, '').toUpperCase();
    const full = /^DH(\d{4})(\d{6,})$/.exec(s);
    if (full) {
        const id = Number(full[2]);
        return validId(id) ? { id, code: s } : null;
    }
    const bare = /^#?(\d+)$/.exec(s);
    if (bare) {
        const id = Number(bare[1]);
        return validId(id) ? { id, code: null } : null;
    }
    return null;
}

module.exports = { orderDocCode, parseOrderCode };
