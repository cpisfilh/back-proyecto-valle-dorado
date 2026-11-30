import { Router } from "express";
import { individual } from "../controllers/reporte.controller.js";
import { requireAuth } from "../middlewares/requireAuth.js";

const router = Router();

router.post("/individual", requireAuth, individual);

export default router;
