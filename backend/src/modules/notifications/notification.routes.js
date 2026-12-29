import { Router } from "express";
import { authenticate } from "../../middleware/auth.js";
import { validate } from "../../middleware/validate.js";
import { idParamSchema } from "../../utils/validators.js";
import { listNotificationsQuerySchema, preferencesSchema } from "./notification.validator.js";
import { list, count, read, readAll, getPrefs, setPrefs } from "./notification.controller.js";

const router = Router();
router.use(authenticate);

// Fixed paths first, "/:id" last
router.get("/unread-count", count);
router.get("/preferences", getPrefs);
router.patch("/preferences", validate({ body: preferencesSchema }), setPrefs);
router.post("/read-all", readAll);
router.get("/", validate({ query: listNotificationsQuerySchema }), list);
router.patch("/:id/read", validate({ params: idParamSchema }), read);

export default router;