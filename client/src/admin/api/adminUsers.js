import { authFetch } from "../../api/http";

export const getAllUsers = (token) => authFetch("/api/users", { token });

// role: "admin" | "customer"
export const updateUserRole = (id, role, token) =>
    authFetch(`/api/users/${id}/role`, {
        method: "PATCH",
        body: { role },
        token,
    });
