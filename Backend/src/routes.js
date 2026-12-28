import { Router } from "express";
import authRoutes from "./modules/auth/auth.routes.js";
import categoryRoutes from "./modules/categories/category.routes.js";
import transactionRoutes from "./modules/transactions/transaction.routes.js";
import budgetRoutes from "./modules/budgets/budget.routes.js";
import dashBoardRoutes from "./modules/dashBoard/dashBoard.routes.js";
import notificationRoutes from "./modules/notifications/notification.routes.js";
import recurringRoutes from "./modules/recurring/recurring.routes.js";
import aiRoutes from "./modules/ai/ai.routes.js";
import billingRoutes from "./modules/billing/billing.routes.js";
import adminRoutes from "./modules/admin/admin.routes.js";
import userRoutes from "./modules/users/user.routes.js";



const router = Router();

router.use("/auth", authRoutes);
router.use("/categories", categoryRoutes);
router.use("/transactions", transactionRoutes);
router.use("/budgets", budgetRoutes);
router.use("/dashboard", dashBoardRoutes);
router.use("/notifications", notificationRoutes);
router.use("/recurring", recurringRoutes);
router.use("/ai", aiRoutes);
router.use("/billing", billingRoutes);
router.use("/admin", adminRoutes);
router.use("/users", userRoutes);

export default router;