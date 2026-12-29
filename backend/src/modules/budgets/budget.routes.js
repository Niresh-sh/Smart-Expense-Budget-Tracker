import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { idParamSchema } from "../../utils/validators.js";
import { createBudgetSchema, updateBudgetSchema, statusQuerySchema } from "./budget.validator.js";
import { list, create, update, remove, status } from "./budget.controller.js";


const router = Router();
router.use(authenticate);

router.get("/status", validate({ query: statusQuerySchema }), status); // before "/:id"
router.get("/", list);
router.post("/", validate({ body: createBudgetSchema }), create);
router.patch("/:id", validate({ params: idParamSchema, body: updateBudgetSchema }), update);
router.delete("/:id", validate({ params: idParamSchema }), remove);

export default router;