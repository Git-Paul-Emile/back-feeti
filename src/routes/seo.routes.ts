import { Router } from "express";
import { getSitemap } from "../controller/seo.controller.js";

const router = Router();

// Public — sitemap pour les moteurs de recherche (EX-06).
router.get("/sitemap.xml", getSitemap);

export default router;
