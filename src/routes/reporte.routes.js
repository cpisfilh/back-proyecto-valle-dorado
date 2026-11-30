import { Router } from "express";
import {
  general,
  individual,
} from "../controllers/reporte.controller.js";
import { requireAuth } from "../middlewares/requireAuth.js";

const router = Router();

router.post("/individual", requireAuth, individual);
router.post("/lotes", requireAuth, general);

export default router;
