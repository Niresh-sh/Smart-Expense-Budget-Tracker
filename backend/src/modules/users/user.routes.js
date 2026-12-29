import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { accountLimiter } from "../../middleware/rateLimit.js";
import { todayNptString } from "../../utils/month.js";
import { buildExport } from "./export.service.js";
import { deleteAccountWithPassword } from "./account.service.js";

const router = Router();
router.use(authenticate);

router.get("/me/export", accountLimiter, async (req, res) => {
  const data = await buildExport(req.user.id);
  res.setHeader("Content-Disposition", `attachment; filename="smart-tracker-export-${todayNptString()}.json"`);
  res.type("application/json").send(JSON.stringify(data, null, 2));
});

router.post(
  "/me/delete",
  accountLimiter,
  validate({ body: z.object({ password: z.string().min(1).max(200), confirm: z.literal("DELETE") }) }),
  async (req, res) => {
    await deleteAccountWithPassword(req.user.id, req.valid.body.password);
    res.status(204).end();
  },
);

export default router;