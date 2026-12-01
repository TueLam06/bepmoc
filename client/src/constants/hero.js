// Video banner trang chủ (3-5s, lặp lại, không tiếng). Upload lên Cloudinary thư mục bepmoc/banner
// rồi dán link dạng https://res.cloudinary.com/<cloud>/video/upload/v.../bepmoc/banner/xxx.mp4
// Để trống thì banner dùng các ảnh trượt bên dưới.
export const HERO_VIDEO_URL = "";

// Chữ hiện khi dùng video hoặc khi không có ảnh nào
export const HERO_DEFAULT_TEXT = {
    eyebrow: "Đồ gỗ gia dụng",
    title: "Đồ gỗ tự nhiên cho căn bếp và bàn ăn.",
};

// Các slide của banner trượt khi chưa có video (ảnh Unsplash, giấy phép dùng thương mại miễn phí), theo thứ tự hiện.
// eyebrow: dòng chữ nhỏ phía trên, title: câu lớn; chữ đổi theo ảnh, nút "Xem sản phẩm" giữ nguyên.
// position (tuỳ chọn, theo CSS object-position): phần ảnh giữ lại khi khung cắt bớt, mặc định giữa ảnh.
// Để mảng rỗng thì banner hiện nền màu.
export const HERO_IMAGES = [
    {
        url: "https://res.cloudinary.com/tpb44wc0/image/upload/v1796103583/bepmoc/banner/hero-muong-coc-go.jpg",
        eyebrow: "Làm bằng tay",
        title: "Sản phẩm thủ công mỹ nghệ Việt.",
    },
    {
        url: "https://res.cloudinary.com/tpb44wc0/image/upload/v1796103942/bepmoc/banner/hero-mam-com-bat-go.jpg",
        eyebrow: "Bàn ăn gia đình",
        title: "Cho bữa cơm nhà thêm ấm.",
    },
    {
        url: "https://res.cloudinary.com/tpb44wc0/image/upload/v1796103944/bepmoc/banner/hero-dua-go.jpg",
        // Lấy phần dưới ảnh để đôi đũa nằm trên dòng chữ, không cắt ngang chữ
        position: "50% 80%",
        eyebrow: "Đồ gỗ gia dụng",
        title: "Mộc mạc, bền đẹp mỗi ngày.",
    },
];
