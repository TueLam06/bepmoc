import { useState, useRef, useEffect } from 'react';

// Ô mật khẩu có nút con mắt để ẩn/hiện. Nhận mọi prop của <input> (trừ type)
export default function PasswordInput({ className = '', ...props }) {
    const [visible, setVisible] = useState(false);
    const inputRef = useRef(null);

    // Gửi form thì che lại: ô đang là type="text" lúc gửi có thể bị trình duyệt lưu vào lịch sử gợi ý
    useEffect(() => {
        const form = inputRef.current?.form;
        if (!form) return;
        const hide = () => setVisible(false);
        form.addEventListener('submit', hide);
        return () => form.removeEventListener('submit', hide);
    }, []);

    return (
        <div className="relative">
            <input
                {...props}
                ref={inputRef}
                type={visible ? 'text' : 'password'}
                // Khi hiện chữ, không cho kiểm tra chính tả (có thể gửi chữ lên server của trình duyệt) và tự sửa/viết hoa trên điện thoại
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                className={`${className} pr-11`}
            />
            <button
                type="button"
                onClick={() => setVisible((v) => !v)}
                aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                aria-pressed={visible}
                className="absolute inset-y-0 right-0 flex items-center px-3 text-[#6B6B65] hover:text-[#2F5233] focus:outline-none focus-visible:text-[#2F5233]"
            >
                <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                >
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                    <circle cx="12" cy="12" r="3" />
                    {/* Đang hiện chữ thì gạch chéo con mắt, bấm để ẩn lại */}
                    {visible && <path d="M4 4l16 16" />}
                </svg>
            </button>
        </div>
    );
}
