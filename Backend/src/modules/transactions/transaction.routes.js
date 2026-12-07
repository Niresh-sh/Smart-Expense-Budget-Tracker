import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { idParamSchema } from "../../utils/validators.js";
import {
  createTransactionSchema,
  updateTransactionSchema,
  listTransactionsQuerySchema,
} from "./transaction.validator.js";
import { list, create, getOne, update, remove } from "./transaction.controller.js";

const router = Router();
router.use(authenticate);

router.get("/", validate({ query: listTransactionsQuerySchema }), list);
router.post("/", validate({ body: createTransactionSchema }), create);
router.get("/:id", validate({ params: idParamSchema }), getOne);
router.patch("/:id", validate({ params: idParamSchema, body: updateTransactionSchema }), update);
router.delete("/:id", validate({ params: idParamSchema }), remove);

export default router;