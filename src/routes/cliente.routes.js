import { Router } from "express";
import {
  create,
  get,
  getPredios,
  remove,
  update,
} from "../controllers/cliente.controller.js";
import { requireAuth } from "../middlewares/requireAuth.js";

const router = Router();

router.get("/", requireAuth, get);
router.get("/:clienteId/predios", requireAuth, getPredios);
router.post("/create", requireAuth, create);
router.post("/edit", requireAuth, update);
router.post("/delete", requireAuth, remove);

export default router;
