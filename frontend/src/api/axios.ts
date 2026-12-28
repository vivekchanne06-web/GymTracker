import axios from "axios";


// ==================== ENVIRONMENT ====================

export const baseURL = (import.meta.env.VITE_API_BASE_URL?.trim() || "/api").replace(/\/$/,"").replace(/\/api$/, "/api/v1");


// ==================== AXIOS INSTANCE ====================

const api = axios.create({

    baseURL,

    timeout: 15000,

    withCredentials: true,

    headers: {
        "Content-Type": "application/json",
        Accept: "application/json"
    }

});


// ==================== REQUEST INTERCEPTOR ====================

api.interceptors.request.use(config => {

    if (!navigator.onLine && config.method !== "get") {
        throw new Error("Reconnect before saving changes.");
    }

    return config;

});


// ==================== RESPONSE INTERCEPTOR ====================

api.interceptors.response.use(

    response => response,

    error => {

        if (
            axios.isAxiosError(error) &&
            error.response?.status === 401
        ) {

            window.dispatchEvent(
                new Event("gymtracker:locked")
            );

        }

        return Promise.reject(error);

    }

);


export default api;
