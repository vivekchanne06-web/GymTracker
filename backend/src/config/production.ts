import type { Express } from "express";
import { isIP } from "node:net";
import { getGoogleOAuthConfig } from "./googleOAuth.ts";
import { getTrustedOrigins } from "./origins.ts";

export function productionProxy() {
    const { callbackUrl, frontendUrl } = getGoogleOAuthConfig();
    const frontend = new URL(frontendUrl);
    const assigned = process.env.RENDER_EXTERNAL_URL;
    const origins = getTrustedOrigins();
    const proxy = process.env.TRUSTED_PROXY_IP ?? "";
    if ((assigned && new URL(assigned).origin !== frontend.origin) || frontend.protocol !== "https:" || frontend.pathname !== "/" ||
        new URL(callbackUrl).origin !== frontend.origin ||
        origins.length !== 1 || origins[0] !== frontend.origin ||
        process.env.SERVE_FRONTEND !== "true") {
        throw Error("Expected one HTTPS application origin");
    }
    if (proxy) {
        if (!isIP(proxy)) throw Error("Invalid trusted proxy IP");
        return proxy;
    }
    // The free Render web service only receives public traffic via its load balancer.
    if (process.env.RENDER === "true" && process.env.RENDER_SERVICE_TYPE === "web" &&
        assigned === frontend.origin && frontend.hostname.endsWith(".onrender.com")) return 1;
    throw Error("Expected verified ingress configuration");
}

export function configureProductionTransport(app: Express) {
    app.set("trust proxy", productionProxy());
    app.use((req, res, next) => {
        if (req.method === "GET" && ["/ready", "/health"].includes(req.path)) return next();
        // Express otherwise accepts the first value in a conflicting protocol chain.
        if (!req.secure || req.get("X-Forwarded-Proto") !== "https") return res.sendStatus(403);
        next();
    });
}

export function canInitializeDatabase(name: string) {
    return name === "Gym_Tracker" || name === "gymtracker_v2_prod";
}

export function isReleaseDatabase(name: string) {
    return canInitializeDatabase(name) || name === "gymtracker_v2_dev";
}

export function productionDatabase(uri: URL) {
    const name = uri.pathname.slice(1);
    if (uri.protocol !== "mongodb+srv:" || !uri.username || !uri.password ||
        (name === "Gym_Tracker" && uri.host !== "gymtracker-v2.zj5bocy.mongodb.net") ||
        !uri.pathname.startsWith("/") || !isReleaseDatabase(name) || uri.hash ||
        [...uri.searchParams.keys()].some(k => !["retryWrites", "w", "appName", "authSource"].includes(k)))
        throw Error("Expected approved V2 production SRV database with authenticated TLS");
    return name;
}
