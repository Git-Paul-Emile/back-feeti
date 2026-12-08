import type { Request, Response } from "express";
import { prisma } from "../config/database.js";
import { controllerWrapper } from "../utils/ControllerWrapper.js";
import { buildSitemapXml, type SitemapEntry } from "../utils/sitemap.js";

// Adresse publique du site (FRONT_URL peut valoir localhost selon l'environnement).
const SITE_URL = process.env.PUBLIC_SITE_URL || "https://www.feetistore.com";

const STATIC_PATHS = [
  "/", "/events", "/live", "/replay", "/deals", "/deals/list",
  "/leisure", "/leisure/hotels", "/leisure/restaurants", "/leisure/sports",
  "/leisure/envolee", "/leisure/loisirs", "/leisure/bar-night",
  "/access", "/na-feeti", "/contact", "/legal/faq", "/legal/terms", "/legal/privacy", "/legal/cookies",
  "/legal/notice", "/legal/refund", "/legal/advertising", "/legal/loyalty",
];

// Public — sitemap XML, servi sous https://www.feetistore.com/sitemap.xml (réécriture Vercel).
export const getSitemap = controllerWrapper(async (_req: Request, res: Response) => {
  const today = new Date().toISOString().slice(0, 10);

  const [events, deals, leisureItems] = await Promise.all([
    prisma.event.findMany({
      // Mêmes critères que la liste publique (eventRepository.findAll).
      where: {
        status: "published",
        isPrivateForBadges: false,
        OR: [{ eventPage: { is: null } }, { eventPage: { is: { showOnMainSite: true } } }],
      },
      select: { id: true, updatedAt: true },
    }),
    prisma.deal.findMany({
      where: { status: "published", validUntil: { gte: today } },
      select: { id: true, updatedAt: true },
    }),
    prisma.leisureItem.findMany({
      where: { status: "published" },
      select: { id: true, updatedAt: true },
    }),
  ]);

  const entries: SitemapEntry[] = [
    ...STATIC_PATHS.map((path) => ({ path })),
    ...events.map((e) => ({ path: `/events/${encodeURIComponent(e.id)}`, lastModified: e.updatedAt })),
    ...deals.map((d) => ({ path: `/deals/${encodeURIComponent(d.id)}`, lastModified: d.updatedAt })),
    ...leisureItems.map((l) => ({ path: `/leisure/establishment/${encodeURIComponent(l.id)}`, lastModified: l.updatedAt })),
  ];

  res
    .status(200)
    .type("application/xml")
    .set("Cache-Control", "public, max-age=3600")
    .send(buildSitemapXml(SITE_URL, entries));
});
