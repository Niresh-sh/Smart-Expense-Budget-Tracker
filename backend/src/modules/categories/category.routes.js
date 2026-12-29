import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { idParamSchema } from "../../utils/validators.js";
import { createCategorySchema, updateCategorySchema } from "./category.validator.js";
import { list, create, update, remove } from "./category.controller.js";

const router = Router();
router.use(authenticate); // every route below requires a valid access token

router.get("/", list);
router.post("/", validate({ body: createCategorySchema }), create);
router.patch("/:id", validate({ params: idParamSchema, body: updateCategorySchema }), update);
router.delete("/:id", validate({ params: idParamSchema }), remove);

export default router;