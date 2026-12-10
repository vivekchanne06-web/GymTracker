import axios from "axios";


// ==================== ENVIRONMENT ====================

const baseURL = import.meta.env.VITE_API_BASE_URL?.trim() || "/api";
let accessToken = "";

export function setAccessToken(token: string) { accessToken = token; }

// ==================== AXIOS INSTANCE ====================

const api = axios.create({

    baseURL,

    timeout: 15000,

    headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
    }

});


api.interceptors.request.use(config => {
    if (!navigator.onLine && config.method !== "get") throw new Error("Reconnect before saving changes.");
    if (accessToken) config.headers.Authorization = "Bearer " + accessToken;
    return config;
});
api.interceptors.response.use(response => response, error => {
    if (axios.isAxiosError(error) && error.response?.status === 401) {
        window.dispatchEvent(new Event("gymtracker:locked"));
    }
    return Promise.reject(error);
});

export default api;
