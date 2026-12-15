import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { idParamSchema } from "../../utils/validators.js";
import { createRuleSchema, updateRuleSchema } from "./recurring.validator.js";
import { list, create, update, remove } from "./recurring.controller.js";

const router = Router();
router.use(authenticate);

router.get("/", list);
router.post("/", validate({ body: createRuleSchema }), create);
router.patch("/:id", validate({ params: idParamSchema, body: updateRuleSchema }), update);
router.delete("/:id", validate({ params: idParamSchema }), remove);

export default router;