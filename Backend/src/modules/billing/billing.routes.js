import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { listPlans, getSubscription } from "./billing.service.js";

const router = Router();

// Public, so a pricing page can show before login
router.get("/plans", (req, res) => res.json({ data: listPlans() }));

router.get("/subscription", authenticate, async (req, res) => {
  res.json({ data: await getSubscription(req.user.id) });
});

export default router;