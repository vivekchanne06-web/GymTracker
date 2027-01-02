import { attachCache } from "../offline/cache";
import axios from "axios";

// ==================== ENVIRONMENT ====================

export const baseURL = (import.meta.env.VITE_API_BASE_URL?.trim() || "/api")
    .replace(/\/$/, "")
    .replace(/\/api$/, "/api/v1");

// ==================== AXIOS INSTANCE ====================

const api = axios.create({
    baseURL,

    timeout: 15000,

    withCredentials: true,

    headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
    },
});

// ==================== REQUEST INTERCEPTOR ====================

api.interceptors.request.use((config) => {
    if (!navigator.onLine && config.method !== "get" && !config.data?.sync) {
        throw new Error("Reconnect before saving changes.");
    }

    return config;
});

attachCache(api);
export default api;
