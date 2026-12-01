import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { HERO_VIDEO_URL, HERO_IMAGES, HERO_DEFAULT_TEXT } from "../constants/hero";
import { videoSources, imageUrl } from "../utils/image";

const SLIDE_MS = 4000;
const SIZES = "(min-width: 1280px) 1280px, 100vw";

const prefersReducedMotion = () =>
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Banner đầu trang chủ: video ngắn lặp lại làm nền, hoặc các ảnh trượt ngang (mỗi ảnh một câu chữ riêng),
// không có cả hai thì nền xanh đậm. Nút "Xem sản phẩm" đứng yên.
// Ảnh tự chuyển mỗi 4 giây, trượt vòng một chiều (ảnh cuối sang ảnh đầu vẫn trượt tiếp sang phải), dừng khi rê chuột vào banner hoặc khi người dùng bật "giảm chuyển động".
function HeroBanner() {
    const videoRef = useRef(null);
    const touchX = useRef(null);
    // pos là vị trí trên dải ảnh có thêm bản sao: [bản sao ảnh cuối, ảnh 1..n, bản sao ảnh đầu]
    const [pos, setPos] = useState(1);
    const [animate, setAnimate] = useState(true);
    const [paused, setPaused] = useState(false);

    const src = HERO_VIDEO_URL ? videoSources(HERO_VIDEO_URL, 1600) : null;
    const slides = src ? [] : HERO_IMAGES;
    const count = slides.length;
    const texts = count > 0 ? slides : [HERO_DEFAULT_TEXT];
    const loop = count > 1;
    const track = loop ? [slides[count - 1], ...slides, slides[0]] : slides;
    const offset = loop ? pos : 0;
    const index = loop ? (pos - 1 + count) % count : 0;

    // Người dùng bật "giảm chuyển động" thì dừng video ở khung đầu thay vì phát
    useEffect(() => {
        const video = videoRef.current;
        if (!video) return;
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
        const apply = () => (reduce.matches ? video.pause() : video.play().catch(() => {}));
        apply();
        reduce.addEventListener("change", apply);
        return () => reduce.removeEventListener("change", apply);
    }, []);

    useEffect(() => {
        if (!loop || paused || prefersReducedMotion()) return;
        const timer = setTimeout(() => {
            // Đang kẹt ở bản sao (tab ẩn nên lỡ transitionend) thì nhảy về ảnh thật, lần sau mới trượt
            if (pos === 0 || pos === count + 1) {
                setAnimate(false);
                setPos(pos === 0 ? count : 1);
                return;
            }
            setAnimate(true);
            setPos(pos + 1);
        }, SLIDE_MS);
        return () => clearTimeout(timer);
    }, [loop, count, paused, pos]); // phụ thuộc pos để bấm chuyển tay xong thì đếm lại từ đầu

    // Lùi/tiến một ảnh; đang đứng ở bản sao (chưa trượt xong) thì bỏ qua
    const step = (d) => {
        if (!loop || pos === 0 || pos === count + 1) return;
        if (prefersReducedMotion()) {
            setPos(((pos - 1 + d + count) % count) + 1);
            return;
        }
        setAnimate(true);
        setPos(pos + d);
    };
    const goTo = (i) => {
        setAnimate(true);
        setPos(i + 1);
    };

    // Trượt tới bản sao xong thì nhảy không hiệu ứng về ảnh thật giống hệt, mắt không thấy
    const onTrackEnd = (e) => {
        if (e.target !== e.currentTarget) return;
        if (pos === 0 || pos === count + 1) {
            setAnimate(false);
            setPos(pos === 0 ? count : 1);
        }
    };

    // Vuốt ngang trên điện thoại
    const onTouchStart = (e) => (touchX.current = e.touches[0].clientX);
    const onTouchEnd = (e) => {
        if (touchX.current === null || count < 2) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1);
    };

    return (
        <section className="max-w-7xl mx-auto px-4 md:px-6 pt-6 md:pt-10 pb-12">
            <div
                className="relative isolate overflow-hidden rounded-xl bg-[#2F5233] aspect-[4/5] sm:aspect-[16/10] md:aspect-[12/5]"
                onMouseEnter={() => setPaused(true)}
                onMouseLeave={() => setPaused(false)}
                onFocus={() => setPaused(true)}
                onBlur={() => setPaused(false)}
                onTouchStart={onTouchStart}
                onTouchEnd={onTouchEnd}
            >
                {src && (
                    <video
                        ref={videoRef}
                        className="absolute inset-0 -z-10 h-full w-full object-cover"
                        poster={src.poster || undefined}
                        autoPlay
                        muted
                        loop
                        playsInline
                        preload="metadata"
                        aria-hidden="true"
                    >
                        {src.webm && <source src={src.webm} type="video/webm" />}
                        <source src={src.mp4} type="video/mp4" />
                    </video>
                )}

                {count > 0 && (
                    <div
                        className={`absolute inset-0 -z-10 flex motion-reduce:transition-none ${
                            animate ? "transition-transform duration-700 ease-out" : ""
                        }`}
                        style={{ transform: `translateX(-${offset * 100}%)` }}
                        onTransitionEnd={onTrackEnd}
                        aria-hidden="true"
                    >
                        {track.map(({ url, position }, i) => (
                            <img
                                key={`${i}-${url}`}
                                className="h-full w-full shrink-0 object-cover"
                                style={position ? { objectPosition: position } : undefined}
                                src={imageUrl(url, 1600)}
                                srcSet={[800, 1200, 1600, 2400].map((w) => `${imageUrl(url, w)} ${w}w`).join(", ")}
                                sizes={SIZES}
                                alt=""
                                // Ảnh đầu là ảnh lớn nhất trang nên tải trước; ảnh sau ưu tiên thấp nhưng không lazy,
                                // vì nằm ngoài khung theo chiều ngang nên lazy sẽ trượt tới mới tải, thấy ô trống
                                fetchPriority={i === (loop ? 1 : 0) ? "high" : "low"}
                                draggable="false"
                            />
                        ))}
                    </div>
                )}

                {/* Phủ tối dần từ trái (desktop) / từ dưới (mobile) để chữ trắng luôn đọc được trên nền sáng */}
                <div
                    className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-t from-black/70 via-black/30 to-transparent md:bg-gradient-to-r md:from-black/65 md:via-black/30"
                    aria-hidden="true"
                />

                <div className="pointer-events-none flex h-full flex-col justify-end md:justify-center px-6 py-8 md:px-16">
                    <h1 className="sr-only">Bếp Mộc Linh Đan: đồ gỗ gia dụng</h1>

                    {/* Mọi câu chữ chồng lên cùng một ô lưới nên khung giữ chiều cao của câu dài nhất,
                        nút bên dưới không nhảy lên xuống khi đổi slide; chỉ câu đang hiện mới đọc được */}
                    <div className="grid">
                        {texts.map(({ eyebrow, title }, i) => {
                            const active = i === index;
                            return (
                                <div
                                    key={title}
                                    className={`[grid-area:1/1] flex flex-col justify-end md:justify-center transition-all duration-700 ease-out motion-reduce:transition-none ${
                                        active ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
                                    }`}
                                    aria-hidden={!active}
                                >
                                    <p className="text-sm tracking-wide text-[#D8E2D2] mb-3">{eyebrow}</p>
                                    <p
                                        className="max-w-xl text-balance text-3xl sm:text-4xl md:text-5xl leading-tight text-[#F5F3EE]"
                                        style={{ fontFamily: "'Fraunces', serif" }}
                                    >
                                        {title}
                                    </p>
                                </div>
                            );
                        })}
                    </div>

                    <Link
                        to="/products"
                        className="pointer-events-auto mt-8 inline-flex w-fit items-center gap-2 rounded-md bg-[#F5F3EE] px-5 py-2.5 font-medium text-[#1E3A22] hover:bg-white transition-colors"
                    >
                        Xem sản phẩm
                        <span aria-hidden="true">→</span>
                    </Link>
                </div>

                {count > 1 && (
                    <>
                        <button
                            type="button"
                            onClick={() => step(-1)}
                            aria-label="Ảnh trước"
                            className="absolute left-3 top-1/2 -translate-y-1/2 hidden md:flex h-10 w-10 items-center justify-center rounded-full bg-black/25 text-white/90 hover:bg-black/45 transition-colors"
                        >
                            <span aria-hidden="true">‹</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => step(1)}
                            aria-label="Ảnh sau"
                            className="absolute right-3 top-1/2 -translate-y-1/2 hidden md:flex h-10 w-10 items-center justify-center rounded-full bg-black/25 text-white/90 hover:bg-black/45 transition-colors"
                        >
                            <span aria-hidden="true">›</span>
                        </button>
                        <div className="absolute bottom-4 right-5 flex gap-2">
                            {slides.map(({ url }, i) => (
                                <button
                                    key={url}
                                    type="button"
                                    onClick={() => goTo(i)}
                                    aria-label={`Ảnh ${i + 1}`}
                                    aria-current={i === index}
                                    className={`h-1.5 rounded-full transition-all ${
                                        i === index ? "w-6 bg-white" : "w-1.5 bg-white/50 hover:bg-white/80"
                                    }`}
                                />
                            ))}
                        </div>
                    </>
                )}
            </div>
        </section>
    );
}

export default HeroBanner;
