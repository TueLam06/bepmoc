import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import BrandLogo from "./BrandLogo";

const HOTLINE = "0915635588";
const HOTLINE_LABEL = "0915 635 588";
const ADDRESS = "Đội 7, Thụy Ứng, Thường Tín, Hà Nội";
const SHOPEE_URL = "https://shopee.vn/bepmoclinhdan";
// Số liệu lấy tay từ trang Shopee (12/2026), cập nhật khi chênh nhiều
const SHOPEE_STATS = [
    { value: "4.9★", label: "đánh giá" },
    { value: "10k+", label: "lượt đánh giá" },
    { value: "21k+", label: "người theo dõi" },
];

const fraunces = { fontFamily: "'Fraunces', serif" };

// Icon nét mảnh, dùng currentColor để đổi màu theo chữ
function Icon({ path, className = "h-4 w-4" }) {
    return (
        <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={className}
            aria-hidden="true"
        >
            {path}
        </svg>
    );
}

const icons = {
    chat: <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12Z" />,
    phone: (
        <path d="M5 4h3.5l1.6 4.2-2.1 1.4a11 11 0 0 0 6.4 6.4l1.4-2.1L20 15.5V19a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" />
    ),
    pin: (
        <>
            <path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z" />
            <circle cx="12" cy="9.5" r="2.5" />
        </>
    ),
    bag: (
        <>
            <path d="M5 8h14l-1 12H6L5 8Z" />
            <path d="M9 8V6a3 3 0 0 1 6 0v2" />
        </>
    ),
    arrow: <path d="M7 17 17 7M9 7h8v8" />,
};

function Footer({ title }) {
    const { user } = useAuth();

    const sections = [
        {
            heading: "Mua sắm",
            links: [
                { to: "/", label: "Trang chủ" },
                { to: "/products", label: "Sản phẩm" },
                { to: "/cart", label: "Giỏ hàng" },
            ],
        },
        {
            heading: "Tài khoản",
            links: user
                ? [{ to: "/orders", label: "Đơn hàng của tôi" }]
                : [
                      { to: "/login", label: "Đăng nhập" },
                      { to: "/register", label: "Tạo tài khoản" },
                  ],
        },
    ];

    const linkClass = "text-[#6B6B65] hover:text-[#2F5233] transition-colors";
    const iconClass = "h-4 w-4 shrink-0 text-[#2F5233]";

    return (
        <footer className="bg-[#FAFAF8] border-t border-[#D9D6CC] mt-16">
            <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 pb-8">
                <div className="grid grid-cols-2 lg:grid-cols-12 gap-x-6 gap-y-10">
                    {/* Thương hiệu + Shopee */}
                    <div className="col-span-2 lg:col-span-5">
                        <BrandLogo />
                        <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#6B6B65]">
                            Đồ gỗ gia dụng tự nhiên cho căn bếp Việt: đũa, muôi thìa, thớt, khay và phụ kiện bàn ăn,
                            làm từ gỗ không tẩy nhuộm hóa chất.
                        </p>

                        <a
                            href={SHOPEE_URL}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group mt-6 block max-w-sm rounded-2xl bg-white ring-1 ring-[#D9D6CC] p-4 hover:ring-[#2F5233]/40 transition-shadow"
                        >
                            <div className="flex items-center justify-between gap-3">
                                <span className="inline-flex items-center gap-2 text-sm font-medium text-[#1A1A18]">
                                    <Icon path={icons.bag} className={iconClass} />
                                    Cũng có mặt trên Shopee Mall
                                </span>
                                <Icon
                                    path={icons.arrow}
                                    className="h-4 w-4 text-[#6B6B65] group-hover:text-[#2F5233] transition-colors"
                                />
                            </div>
                            <dl className="mt-3 grid grid-cols-3 gap-2">
                                {SHOPEE_STATS.map((s) => (
                                    <div key={s.label}>
                                        <dt className="sr-only">{s.label}</dt>
                                        <dd className="text-lg leading-none text-[#2F5233]" style={fraunces}>
                                            {s.value}
                                        </dd>
                                        <dd className="mt-1 text-xs text-[#6B6B65]">{s.label}</dd>
                                    </div>
                                ))}
                            </dl>
                        </a>
                    </div>

                    {/* Link điều hướng */}
                    {sections.map((section) => (
                        <nav key={section.heading} className="lg:col-span-2" aria-label={section.heading}>
                            <h3 className="text-base text-[#1A1A18] mb-4" style={fraunces}>
                                {section.heading}
                            </h3>
                            <ul className="space-y-2.5 text-sm">
                                {section.links.map((link) => (
                                    <li key={link.to}>
                                        <Link to={link.to} className={linkClass}>
                                            {link.label}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </nav>
                    ))}

                    {/* Liên hệ */}
                    <div className="col-span-2 lg:col-span-3">
                        <h3 className="text-base text-[#1A1A18] mb-4" style={fraunces}>
                            Liên hệ
                        </h3>
                        <ul className="space-y-3 text-sm">
                            <li>
                                <a href={`tel:${HOTLINE}`} className={`inline-flex items-center gap-2.5 ${linkClass}`}>
                                    <Icon path={icons.phone} className={iconClass} />
                                    Hotline: <span className="font-medium text-[#1A1A18]">{HOTLINE_LABEL}</span>
                                </a>
                            </li>
                            <li>
                                <a
                                    href={`https://zalo.me/${HOTLINE}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={`inline-flex items-center gap-2.5 ${linkClass}`}
                                >
                                    <span className="grid place-items-center h-4 w-4 shrink-0 rounded-[4px] border border-[#2F5233] text-[8px] font-bold leading-none text-[#2F5233]">
                                        Z
                                    </span>
                                    Nhắn Zalo
                                </a>
                            </li>
                            <li>
                                <Link to="/chat" className={`inline-flex items-center gap-2.5 ${linkClass}`}>
                                    <Icon path={icons.chat} className={iconClass} />
                                    Chatbot tư vấn
                                </Link>
                            </li>
                            <li className="flex items-start gap-2.5 text-[#6B6B65]">
                                <Icon path={icons.pin} className={`${iconClass} mt-0.5`} />
                                <address className="not-italic">{ADDRESS}</address>
                            </li>
                        </ul>
                    </div>
                </div>

                {/* Phần dưới cùng */}
                <div className="mt-12 pt-6 border-t border-[#D9D6CC] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm text-[#6B6B65]">
                    <p>
                        © {new Date().getFullYear()} {title}
                    </p>
                    <p>Thanh toán khi nhận hàng (COD) · Đổi trả miễn phí</p>
                </div>
            </div>
        </footer>
    );
}

export default Footer;
