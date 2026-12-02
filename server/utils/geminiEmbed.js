// Gọi API embedding của Gemini (REST batchEmbedContents). Tách riêng file này để test giả lập được,
// không gọi API thật. Gọi thẳng REST vì cần outputDimensionality (768 chiều cho khớp cột vector(768)).
const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001';
const EMBEDDING_DIM = 768;
// Gói miễn phí tính hạn mức theo số đoạn văn mỗi phút (mỗi đoạn trong lô tính 1 lần),
// nên gửi lô nhỏ; gặp 429 thì chờ theo thời gian Google báo rồi thử lại
const BATCH_SIZE = 20;
const MAX_RETRIES = 5;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Thời gian chờ Google gợi ý trong lỗi 429 (RetryInfo.retryDelay, dạng "37s"), mặc định 30 giây
function retryDelayMs(errorBody) {
    try {
        const info = JSON.parse(errorBody).error.details.find((d) => String(d['@type']).endsWith('RetryInfo'));
        const seconds = parseFloat(info.retryDelay);
        if (seconds > 0) return Math.ceil(seconds * 1000) + 1000;
    } catch {
        // lỗi không đúng dạng thì dùng mặc định
    }
    return 30_000;
}

// Chỉ chờ rồi thử lại khi tính vector sản phẩm (chạy nền/script). Câu hỏi của khách thì báo lỗi ngay
// để chat không treo vài phút; route chat bắt lỗi và trả lời bằng danh sách gọn
async function embedBatch(url, batch, taskType) {
    const maxRetries = taskType === 'RETRIEVAL_QUERY' ? 0 : MAX_RETRIES;
    for (let attempt = 0; ; attempt++) {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
            body: JSON.stringify({
                requests: batch.map((text) => ({
                    model: `models/${EMBEDDING_MODEL}`,
                    content: { parts: [{ text }] },
                    taskType,
                    outputDimensionality: EMBEDDING_DIM,
                })),
            }),
        });
        if (res.ok) return (await res.json()).embeddings.map((e) => e.values);

        const body = await res.text();
        if (res.status === 429 && attempt < maxRetries) {
            await sleep(retryDelayMs(body));
            continue;
        }
        throw new Error(`Gemini embedding lỗi ${res.status}: ${body.slice(0, 300)}`);
    }
}

// taskType: 'RETRIEVAL_DOCUMENT' khi tính vector cho sản phẩm, 'RETRIEVAL_QUERY' cho câu hỏi của khách
async function embedTexts(texts, taskType) {
    if (!process.env.GEMINI_API_KEY) throw new Error('Chưa set GEMINI_API_KEY');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:batchEmbedContents`;
    const vectors = [];
    for (let i = 0; i < texts.length; i += BATCH_SIZE) {
        vectors.push(...(await embedBatch(url, texts.slice(i, i + BATCH_SIZE), taskType)));
    }
    return vectors;
}

module.exports = { embedTexts, EMBEDDING_MODEL, EMBEDDING_DIM };
