import { Router } from "express";
import { getAnalytics, sections } from "../services/analytics/report.ts";

const router = Router();
for (const section of sections) {
    router.get("/" + section, async (req, res) => {
        const data = await getAnalytics(req.auth!.userId, section, req.query);
        res.json({ success: true, data });
    });
}
export default router;
