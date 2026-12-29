import { Router } from "express";
import { z } from "zod";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { checkoutLimiter, verifyLimiter } from "../../middleware/rateLimit.js";
import { listPlans, getSubscription } from "./billing.service.js";
import { createCheckout, verifyPayment, listPayments } from "./payment.service.js";

const router = Router();

// Public, so a pricing page can show before login
router.get("/plans", (req, res) => res.json({ data: listPlans() }));

router.use(authenticate);

router.get("/subscription", async (req, res) => {
  res.json({ data: await getSubscription(req.user.id) });
});

router.get("/payments", async (req, res) => {
  res.json({ data: await listPayments(req.user.id) });
});

router.post(
  "/checkout",
  checkoutLimiter,
  validate({ body: z.object({ plan: z.enum(["monthly", "yearly"]) }) }),
  async (req, res) => {
    res.json({ data: await createCheckout(req.user.id, req.valid.body.plan) });
  },
);

router.post(
  "/verify",
  verifyLimiter,
  validate({ body: z.object({ pidx: z.string().trim().regex(/^[A-Za-z0-9]{10,40}$/, "Invalid payment reference") }) }),
  async (req, res) => {
    res.json({ data: await verifyPayment(req.user.id, req.valid.body.pidx) });
  },
);

export default router;