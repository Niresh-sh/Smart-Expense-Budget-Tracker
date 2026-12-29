import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { dashboardQuerySchema } from "./dashBoard.validator.js";
import {dashboard} from "./dashBoard.controller.js";

const router = Router();
router.get("/", authenticate, validate({ query: dashboardQuerySchema }), dashboard);

export default router;