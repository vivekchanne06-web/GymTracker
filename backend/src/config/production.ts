import { isIP } from "node:net";
import { getGoogleOAuthConfig } from "./googleOAuth.ts";
import { getTrustedOrigins } from "./origins.ts";

export function productionProxy() {
    const { callbackUrl, frontendUrl } = getGoogleOAuthConfig();
    const frontend = new URL(frontendUrl);
    const assigned = process.env.RENDER_EXTERNAL_URL;
    const origins = getTrustedOrigins();
    const proxy = process.env.TRUSTED_PROXY_IP ?? "";
    if ((assigned && new URL(assigned).origin !== frontend.origin) || !isIP(proxy) || frontend.protocol !== "https:" || frontend.pathname !== "/" ||
        new URL(callbackUrl).origin !== frontend.origin ||
        origins.length !== 1 || origins[0] !== frontend.origin ||
        process.env.SERVE_FRONTEND !== "true") {
        throw Error("Expected one verified proxy IP and one HTTPS application origin");
    }
    return proxy;
}

export function productionDatabase(uri: URL) {
    const name = "gymtracker_v2_prod";
    if (uri.protocol !== "mongodb+srv:" || !uri.username || !uri.password ||
        uri.pathname !== "/" + name || uri.hash ||
        [...uri.searchParams.keys()].some(k => !["retryWrites", "w", "appName", "authSource"].includes(k)))
        throw Error("Expected dedicated V2 production SRV database with authenticated TLS");
    return name;
}
