// Chạy trước mỗi file test, sau khi Jest sẵn sàng

// Không gửi mail thật: test đọc token từ tham số của các hàm này (mock.calls)
jest.mock('../../utils/mailer', () => ({
    sendMail: jest.fn().mockResolvedValue(),
    sendVerificationEmail: jest.fn().mockResolvedValue(),
    sendPasswordResetEmail: jest.fn().mockResolvedValue(),
    sendOrderConfirmationEmail: jest.fn().mockResolvedValue(),
    sendShippingFeeEmail: jest.fn().mockResolvedValue(),
    sendOrderShippedEmail: jest.fn().mockResolvedValue(),
    sendNewOrderAdminEmail: jest.fn().mockResolvedValue(),
}));

// Không gọi API embedding thật: vector giả theo từ khoá, mỗi từ khoá một chiều riêng,
// nên câu hỏi chứa "thớt" sẽ gần sản phẩm có chữ "thớt" nhất. Chiều cuối luôn có giá trị để vector không bằng 0.
jest.mock('../../utils/geminiEmbed', () => {
    const KEYWORDS = ['đũa', 'thớt', 'khay', 'lược', 'muôi', 'bát'];
    const fakeVector = (text) => {
        const lower = text.toLowerCase();
        const v = new Array(768).fill(0);
        KEYWORDS.forEach((k, i) => {
            if (lower.includes(k)) v[i] = 1;
        });
        v[767] = 0.1;
        return v;
    };
    return {
        EMBEDDING_MODEL: 'test-model',
        EMBEDDING_DIM: 768,
        embedTexts: jest.fn(async (texts) => texts.map(fakeVector)),
    };
});

beforeEach(() => {
    jest.clearAllMocks();
    // Route in lỗi ra console.error cả với lỗi đã lường trước (vd hết hàng), ẩn đi cho gọn kết quả
    jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterAll(async () => {
    await require('../../config/db').end();
});
