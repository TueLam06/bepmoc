import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import ProductCard from "./ProductCard";
import { getProducts } from "../api/products";

const fraunces = { fontFamily: "'Fraunces', serif" };

function Icon({ children, className = "h-5 w-5" }) {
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
            {children}
        </svg>
    );
}

// Cam kết của shop, nhắc lại để khách yên tâm đặt đơn đầu tiên
const PROMISES = [
    {
        title: "Thanh toán khi nhận hàng",
        text: "Chỉ nhận COD, không cần chuyển khoản trước",
        icon: (
            <>
                <rect x="2.5" y="6" width="19" height="12" rx="2" />
                <circle cx="12" cy="12" r="2.5" />
            </>
        ),
    },
    {
        title: "Đổi trả miễn phí",
        text: "Shop hỗ trợ đổi trả, bạn không mất phí",
        icon: (
            <>
                <path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" />
                <path d="M21 3v5h-5" />
                <path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" />
                <path d="M3 21v-5h5" />
            </>
        ),
    },
    {
        title: "Báo phí ship khi xác nhận",
        text: "Shop xác nhận đơn rồi mới báo phí vận chuyển",
        icon: (
            <>
                <path d="M3 7h11v9H3z" />
                <path d="M14 10h4l3 3v3h-7" />
                <circle cx="7" cy="17.5" r="1.5" />
                <circle cx="17" cy="17.5" r="1.5" />
            </>
        ),
    },
];

// Trang "Đơn hàng của tôi" khi chưa có đơn: lời mời mua, cam kết của shop và vài sản phẩm mới
function EmptyOrders() {
    const [products, setProducts] = useState([]);

    useEffect(() => {
        let ignore = false;
        getProducts({ sort: "newest", order: "desc", page: 1, limit: 4 })
            .then((data) => {
                if (!ignore) setProducts(data.items || []);
            })
            // Gợi ý chỉ là phụ, lỗi thì ẩn đi
            .catch(() => {});
        return () => {
            ignore = true;
        };
    }, []);

    return (
        <div className="space-y-10">
            <section className="rounded-xl border border-[#D9D6CC] bg-white px-6 py-10 sm:px-10 text-center">
                <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-[#F5F3EE] text-[#2F5233]">
                    <Icon className="h-8 w-8">
                        <path d="M5 8h14l-1 12H6L5 8Z" />
                        <path d="M9 8V6a3 3 0 0 1 6 0v2" />
                    </Icon>
                </span>
                <h2 className="mt-5 text-2xl text-[#1A1A18]" style={fraunces}>
                    Bạn chưa có đơn hàng nào
                </h2>
                <p className="mx-auto mt-2 max-w-md text-[#6B6B65]">
                    Đũa, muôi thìa, thớt, khay gỗ tự nhiên cho căn bếp nhà mình. Chưa biết chọn gì thì hỏi chatbot
                    để được gợi ý.
                </p>
                <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
                    <Link
                        to="/products"
                        className="w-full sm:w-auto px-5 py-2.5 bg-[#2F5233] text-[#F5F3EE] rounded-md hover:bg-[#26401E] transition-colors"
                    >
                        Mua sắm ngay
                    </Link>
                    <Link
                        to="/chat"
                        className="w-full sm:w-auto px-5 py-2.5 border border-[#D9D6CC] text-[#1A1A18] rounded-md hover:border-[#2F5233] hover:text-[#2F5233] transition-colors"
                    >
                        Hỏi chatbot tư vấn
                    </Link>
                </div>
                <p className="mt-6 text-sm text-[#6B6B65]">
                    Đã đặt hàng khi chưa đăng nhập?{" "}
                    <Link to="/track-order" className="text-[#2F5233] font-medium underline underline-offset-2">
                        Tra cứu đơn hàng
                    </Link>
                </p>
            </section>

            <ul className="grid gap-4 sm:grid-cols-3">
                {PROMISES.map((p) => (
                    <li key={p.title} className="flex items-start gap-3">
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F5F3EE] text-[#2F5233]">
                            <Icon>{p.icon}</Icon>
                        </span>
                        <div>
                            <p className="text-sm font-medium text-[#1A1A18]">{p.title}</p>
                            <p className="mt-0.5 text-[13px] text-[#6B6B65]">{p.text}</p>
                        </div>
                    </li>
                ))}
            </ul>

            {products.length > 0 && (
                <section>
                    <div className="mb-4 flex items-end justify-between gap-4">
                        <h2 className="text-xl text-[#1A1A18]" style={fraunces}>
                            Sản phẩm mới
                        </h2>
                        <Link to="/products" className="text-sm text-[#2F5233] font-medium underline underline-offset-2">
                            Xem tất cả
                        </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                        {products.map((p) => (
                            <ProductCard key={p.id} product={p} />
                        ))}
                    </div>
                </section>
            )}
        </div>
    );
}

export default EmptyOrders;
