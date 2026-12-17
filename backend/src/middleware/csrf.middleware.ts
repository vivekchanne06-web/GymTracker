import type {
    Request,
    Response,
    NextFunction
} from "express";

const SAFE_METHODS = new Set([
    "GET",
    "HEAD",
    "OPTIONS"
]);

export const createCsrfMiddleware = (
    allowedOrigins: readonly string[]
) => {

    const trustedOrigins = new Set(
        allowedOrigins.map(origin => new URL(origin).origin)
    );

    return (
        req: Request,
        res: Response,
        next: NextFunction
    ): void => {

        if (SAFE_METHODS.has(req.method.toUpperCase())) {
            next();
            return;
        }

        const origin = req.get("origin");

        if (!origin || !trustedOrigins.has(origin)) {
            res.status(403).json({
                success: false,
                message: "Request origin is not trusted"
            });
            return;
        }

        next();
    };
};