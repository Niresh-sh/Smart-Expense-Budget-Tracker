import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { requireAdmin } from "../../middleware/admin.js";
import { validate } from "../../middleware/validate.js";
import { adminLimiter } from "../../middleware/rateLimit.js";
import { idParamSchema } from "../../utils/validators.js";
import * as svc from "./admin.service.js";

const router = Router();
router.use(authenticate, requireAdmin, adminLimiter);

const paging = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
const reason = z.string().trim().min(5, "Please give a reason (at least 5 characters)").max(300);
const ip = (req) => req.ip;

router.get("/stats", async (req, res) => res.json({ data: await svc.getStats() }));

router.get(
  "/users",
  validate({
    query: z.object({
      ...paging,
      search: z.string().trim().min(1).max(100).optional(),
      plan: z.enum(["free", "pro"]).optional(),
      status: z.enum(["active", "disabled"]).optional(),
    }),
  }),
  async (req, res) => res.json({ data: await svc.listUsers(req.valid.query) }),
);

router.get("/users/:id", validate({ params: idParamSchema }), async (req, res) => {
  res.json({ data: await svc.getUserDetail(req.valid.params.id) });
});

router.patch(
  "/users/:id/status",
  validate({ params: idParamSchema, body: z.object({ status: z.enum(["active", "disabled"]), reason }) }),
  async (req, res) => {
    const { status, reason: why } = req.valid.body;
    res.json({ data: await svc.setUserStatus(req.user.id, req.valid.params.id, status, why, ip(req)) });
  },
);

router.post(
  "/users/:id/plan",
  validate({
    params: idParamSchema,
    body: z.discriminatedUnion("action", [
      z.object({ action: z.literal("grant"), days: z.number().int().min(1).max(366), reason }),
      z.object({ action: z.literal("revoke"), reason }),
    ]),
  }),
  async (req, res) => {
    const body = req.valid.body;
    const data =
      body.action === "grant"
        ? await svc.grantPro(req.user.id, req.valid.params.id, body, ip(req))
        : await svc.revokePro(req.user.id, req.valid.params.id, body, ip(req));
    res.json({ data });
  },
);

router.get(
  "/payments",
  validate({
    query: z.object({
      ...paging,
      status: z.enum(["attention", "pending", "completed", "canceled", "expired", "failed", "refunded", "review"]).optional(),
    }),
  }),
  async (req, res) => res.json({ data: await svc.listAllPayments(req.valid.query) }),
);

router.post(
  "/payments/:id/resolve",
  validate({ params: idParamSchema, body: z.object({ note: reason }) }),
  async (req, res) => res.json({ data: await svc.resolvePayment(req.user.id, req.valid.params.id, req.valid.body.note, ip(req)) }),
);

router.post("/payments/:id/recheck", validate({ params: idParamSchema }), async (req, res) => {
  res.json({ data: await svc.recheckPayment(req.user.id, req.valid.params.id, ip(req)) });
});

router.get("/audit", validate({ query: z.object(paging) }), async (req, res) => {
  res.json({ data: await svc.listAudit(req.valid.query) });
});

export default router;