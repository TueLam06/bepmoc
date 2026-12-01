import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { getAllUsers, updateUserRole } from "../api/adminUsers";

const ROLE_LABELS = {
    customer: "Khách hàng",
    admin: "Admin",
};

const ROLE_BADGE = {
    customer: "bg-[#EFEDE6] text-[#6B6B65]",
    admin: "bg-[#E5EEE0] text-[#2F5233]",
};

// Bỏ dấu để gõ "nguyen" vẫn tìm ra "Nguyễn"
const normalize = (s) =>
    (s || "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/đ/g, "d")
        .replace(/Đ/g, "D")
        .toLowerCase();

export default function UserList() {
    const { token, user: currentUser } = useAuth();
    const [users, setUsers] = useState([]);
    const [search, setSearch] = useState("");
    const [filterRole, setFilterRole] = useState("");
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [savingId, setSavingId] = useState(null);

    useEffect(() => {
        let ignore = false;
        getAllUsers(token)
            .then((data) => {
                if (ignore) return;
                setUsers(data);
                setError("");
            })
            .catch((err) => !ignore && setError(err.message || "Lỗi tải danh sách người dùng"))
            .finally(() => !ignore && setLoading(false));
        return () => {
            ignore = true;
        };
    }, [token]);

    // Số user ít nên lọc ngay ở trình duyệt, không cần gọi lại API mỗi lần gõ
    const visibleUsers = useMemo(() => {
        const q = normalize(search.trim());
        return users.filter((u) => {
            if (filterRole && u.role !== filterRole) return false;
            if (!q) return true;
            return [u.name, u.email, u.phone].some((v) => normalize(v).includes(q));
        });
    }, [users, search, filterRole]);

    const adminCount = users.filter((u) => u.role === "admin").length;

    const handleRoleChange = async (u, newRole) => {
        const message =
            newRole === "admin"
                ? `Cấp quyền admin cho ${u.name} (${u.email})? Người này sẽ xem và sửa được toàn bộ đơn hàng, sản phẩm và người dùng.`
                : `Gỡ quyền admin của ${u.name} (${u.email})?`;
        if (!window.confirm(message)) return;

        setSavingId(u.id);
        try {
            await updateUserRole(u.id, newRole, token);
            setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, role: newRole } : x)));
        } catch (err) {
            alert(err.message || "Lỗi đổi quyền");
        } finally {
            setSavingId(null);
        }
    };

    return (
        <div>
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
                <div>
                    <h2
                        className="text-2xl text-[#1A1A18]"
                        style={{ fontFamily: "'Fraunces', serif" }}
                    >
                        Người dùng
                    </h2>
                    {!loading && !error && (
                        <p className="text-sm text-[#6B6B65] mt-1">
                            {users.length} tài khoản, {adminCount} admin
                        </p>
                    )}
                </div>

                <div className="flex items-center gap-3">
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Tìm theo tên, email, SĐT"
                        className="w-64 rounded-md border border-[#D9D6CC] bg-white px-3 py-2 text-sm text-[#1A1A18]"
                    />
                    <select
                        value={filterRole}
                        onChange={(e) => setFilterRole(e.target.value)}
                        className="rounded-md border border-[#D9D6CC] bg-white px-3 py-2 text-sm text-[#1A1A18]"
                    >
                        <option value="">Tất cả quyền</option>
                        {Object.entries(ROLE_LABELS).map(([value, label]) => (
                            <option key={value} value={value}>
                                {label}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {loading && (
                <div className="flex justify-center py-16">
                    <div className="w-8 h-8 rounded-full border-2 border-[#D9D6CC] border-t-[#2F5233] animate-spin" />
                </div>
            )}

            {error && (
                <div className="rounded-md border border-[#E3C6C3] bg-[#FBF1F0] px-5 py-4 text-[#B3413B] text-sm">
                    Lỗi: {error}
                </div>
            )}

            {!loading && !error && (
                <div className="rounded-md border border-[#E5E3DC] bg-white overflow-hidden">
                    <table className="w-full text-sm">
                        <thead>
                        <tr className="border-b border-[#E5E3DC] bg-[#FAFAF8] text-left text-[#6B6B65] whitespace-nowrap">
                            <th className="px-4 py-3 font-medium">ID</th>
                            <th className="px-4 py-3 font-medium">Tên</th>
                            <th className="px-4 py-3 font-medium">Email</th>
                            <th className="px-4 py-3 font-medium">SĐT</th>
                            <th className="px-4 py-3 font-medium text-right">Số đơn</th>
                            <th className="px-4 py-3 font-medium">Ngày đăng ký</th>
                            <th className="px-4 py-3 font-medium">Quyền</th>
                        </tr>
                        </thead>
                        <tbody>
                        {visibleUsers.map((u) => {
                            const isSelf = currentUser && String(currentUser.id) === String(u.id);
                            return (
                                <tr
                                    key={u.id}
                                    className="border-b border-[#EFEDE6] last:border-0 text-[#1A1A18]"
                                >
                                    <td className="px-4 py-3">#{u.id}</td>
                                    <td className="px-4 py-3">
                                        {u.name}
                                        {isSelf && (
                                            <span className="ml-2 text-xs text-[#6B6B65]">(bạn)</span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3">
                                        {u.email}
                                        {!u.email_verified && (
                                            <span
                                                className="ml-2 inline-block px-2 py-0.5 rounded text-xs bg-[#FBF1DF] text-[#8A6D1D]"
                                                title="Chưa bấm link xác thực trong email"
                                            >
                                                Chưa xác thực
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-4 py-3 text-[#6B6B65]">{u.phone || "—"}</td>
                                    <td className="px-4 py-3 text-right">{u.order_count}</td>
                                    <td className="px-4 py-3 text-[#6B6B65]">
                                        {u.created_at
                                            ? new Date(u.created_at).toLocaleDateString("vi-VN")
                                            : ""}
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="flex items-center gap-2">
                                            <span
                                                className={`inline-block px-2 py-1 rounded text-xs font-medium ${ROLE_BADGE[u.role] || ROLE_BADGE.customer}`}
                                            >
                                                {ROLE_LABELS[u.role] || u.role}
                                            </span>
                                            {/* Server không cho tự hạ quyền mình, ẩn luôn ô chọn để khỏi bấm nhầm */}
                                            {!isSelf && (
                                                <select
                                                    value={u.role}
                                                    disabled={savingId === u.id}
                                                    onChange={(e) => handleRoleChange(u, e.target.value)}
                                                    aria-label={`Đổi quyền của ${u.name}`}
                                                    className="rounded border border-[#D9D6CC] bg-white text-xs px-2 py-1 disabled:opacity-50"
                                                >
                                                    {Object.entries(ROLE_LABELS).map(([value, label]) => (
                                                        <option key={value} value={value}>
                                                            {label}
                                                        </option>
                                                    ))}
                                                </select>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                        {visibleUsers.length === 0 && (
                            <tr>
                                <td colSpan="7" className="px-4 py-10 text-center text-[#6B6B65]">
                                    {users.length === 0
                                        ? "Chưa có người dùng nào"
                                        : "Không tìm thấy người dùng phù hợp"}
                                </td>
                            </tr>
                        )}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}
