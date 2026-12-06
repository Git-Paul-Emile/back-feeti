import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { StatusCodes } from "http-status-codes";
import { AppError } from "../utils/AppError.js";
import { logger } from "../utils/logger.js";
import authRouter from "../routes/auth.routes.js";
import eventRouter from "../routes/event.routes.js";
import uploadRouter from "../routes/upload.routes.js";
import ticketRouter from "../routes/ticket.routes.js";
import adminRouter from "../routes/admin.routes.js";
import categoryRouter from "../routes/category.routes.js";
import seoRouter from "../routes/seo.routes.js";
import countryRouter from "../routes/country.routes.js";
import dealRouter from "../routes/deal.routes.js";
import dealCategoryRouter from "../routes/dealCategory.routes.js";
import leisureRouter from "../routes/leisure.routes.js";
import blogRouter from "../routes/blog.routes.js";
import controllerRouter from "../routes/controller.routes.js";
import deliveryRouter from "../routes/delivery.routes.js";
import transactionRouter from "../routes/transaction.routes.js";
import walletRouter from "../routes/wallet.routes.js";
import payoutRouter from "../routes/payout.routes.js";
import reportingRouter from "../routes/reporting.routes.js";
import loyaltyRouter from "../routes/loyalty.routes.js";
import integrationRouter from "../routes/integration.routes.js";
import liveEventConsentRouter from "../routes/liveEventConsent.routes.js";
import paymentRouter from "../routes/payment.routes.js";
import accessRouter from "../routes/access.routes.js";
import chatbotRouter from "../routes/chatbot.routes.js";
import promotionRouter from "../routes/promotion.routes.js";
import establishmentRouter from "../routes/establishment.routes.js";
import notificationRouter from "../routes/notification.routes.js";
import creatorRouter from "../routes/creator.routes.js";
import newsletterRouter from "../routes/newsletter.routes.js";
import contactRouter from "../routes/contact.routes.js";
import { publicEventPageRouter, organizerEventPageRouter } from "../routes/eventPage.routes.js";

const app = express();

const buildLocalhostOrigins = (startPort: number, count: number) =>
  Array.from({ length: count }, (_, index) => `http://localhost:${startPort + index}`);

const configuredFrontUrl = process.env.FRONT_URL || 'http://localhost:3000';
const configuredFeetiPlayUrl = process.env.FEETIPLAY_URL || 'http://localhost:5173';

// Origines supplémentaires via env, séparées par des virgules (ex: EXTRA_ALLOWED_ORIGINS=https://feetistore.com,https://feetiplay.com)
const extraOrigins = (process.env.EXTRA_ALLOWED_ORIGINS || '')
  .split(',')
  .map(o => o.trim())
  .filter(Boolean);

export const allowedOrigins = [
  configuredFrontUrl,
  configuredFeetiPlayUrl,
  ...extraOrigins,
  'http://localhost:8080',
  ...buildLocalhostOrigins(3000, 3),
  ...buildLocalhostOrigins(5173, 3),
];

// Pages événement : https://{slug}.<EVENT_PAGES_ROOT_DOMAIN> et, en dev, http://{slug}.localhost:<port>
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const eventPagesRootDomain = process.env.EVENT_PAGES_ROOT_DOMAIN || "feetistore.com";
const eventPageOriginPatterns = [
  new RegExp(`^https://[a-z0-9-]{1,63}\\.${escapeRegExp(eventPagesRootDomain)}$`),
  ...(process.env.NODE_ENV?.trim() !== "production" ? [/^http:\/\/([a-z0-9-]{1,63}\.)?localhost:\d+$/] : []),
];

// Configuration CORS
const corsOptions = {
  origin: (origin: string | undefined, callback: (err: Error | null, allowed?: boolean) => void) => {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    if (eventPageOriginPatterns.some((re) => re.test(origin))) return callback(null, true);
    logger.warn(`[CORS] Origine bloquée : ${origin}`);
    return callback(new Error('CORS policy: origin not allowed'), false);
  },
  credentials: true,
};

app.use(helmet());
app.use(cors(corsOptions));

// Parser JSON et cookies
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(globalLimiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Trop de tentatives, réessayez plus tard.' },
});

// Routes
app.get('/api/health', (_req, res) => {
  res.json({ status: 'OK', message: 'API opérationnelle' });
});

app.use('/api/auth', authLimiter, authRouter);
app.use('/api/events', eventRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/tickets', ticketRouter);
app.use('/api/admin', adminRouter);
app.use('/api/categories', categoryRouter);
app.use('/api/countries', countryRouter);
app.use('/api/deals', dealRouter);
app.use('/api/deal-categories', dealCategoryRouter);
app.use('/api/leisure', leisureRouter);
app.use('/api/blog', blogRouter);
app.use('/api/controller', controllerRouter);
app.use('/api/delivery', deliveryRouter);
// ─── Système financier ────────────────────────────────────────────────
app.use('/api/transactions', transactionRouter);
app.use('/api/wallet', walletRouter);
app.use('/api/payouts', payoutRouter);
app.use('/api/reporting', reportingRouter);
// ─── Feeti Na Feeti — Fidélité ────────────────────────────────────────────────
app.use('/api/loyalty', loyaltyRouter);
// ─── Intégration FeetiPlay ────────────────────────────────────────────────────
app.use('/api/integration', integrationRouter);
// ─── Consentement événements live/mixte ──────────────────────────────────────
app.use('/api/live-event-consent', liveEventConsentRouter);
// ─── Paiements (simulation) ───────────────────────────────────────────────────
app.use('/api/payments', paymentRouter);
// ─── Feeti Access — Contrôle d'accès & Gestion des zones ─────────────────────
app.use('/api/access', accessRouter);
// ─── Chatbot Dialogflow ───────────────────────────────────────────────────────
app.use('/api/chatbot', chatbotRouter);
// ─── Promotions self-service ──────────────────────────────────────────────────
app.use('/api/promotion', promotionRouter);
// ─── Notifications (email, SMS, push) ─────────────────────────────────────────
app.use('/api/notifications', notificationRouter);
// ─── Système créateur / influenceur ──────────────────────────────────────────
app.use('/api/creators', creatorRouter);
// ─── Espace propriétaires d'établissement ────────────────────────────────────
app.use('/api/establishment', establishmentRouter);
// ─── Newsletter (inscription footer + désinscription) ────────────────────────
app.use('/api/newsletter', newsletterRouter);
app.use('/api/contact', contactRouter);
// ─── SEO (sitemap) ───────────────────────────────────────────────────────────
app.use('/api/seo', seoRouter);
// ─── Pages événement ({slug}.feetistore.com) ─────────────────────────────────
app.use('/api/public', publicEventPageRouter);
app.use('/api/organizer/event-pages', organizerEventPageRouter);

// Middleware pour routes non trouvées
app.use((_req, res) => {
 res.status(StatusCodes.NOT_FOUND).json({ message: "Route non trouvée" });
});

// Middleware de gestion des erreurs
app.use((err: Error | AppError, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);

  // Gestion des erreurs Prisma (qui ont 'code' et 'meta')
  if ('code' in err && typeof err.code === 'string') {
    switch (err.code) {
      case 'P2002':
        return res.status(StatusCodes.BAD_REQUEST).json({
          message: `Conflit unique sur le champ: ${(err as any).meta?.target || 'inconnu'}`
        });
      case 'P2025':
        return res.status(StatusCodes.NOT_FOUND).json({ message: 'Ressource non trouvée' });
      case 'P2003':
        return res.status(StatusCodes.BAD_REQUEST).json({
          message: 'Suppression impossible : cet élément est encore référencé ailleurs (ex: des échanges ou historiques liés existent). Désactivez-le plutôt que de le supprimer.'
        });
      default:
        return res.status(StatusCodes.INTERNAL_SERVER_ERROR).json({ message: 'Erreur de base de données inconnue' });
    }
  }

  // Gestion des AppError et autres erreurs
  const statusCode = (err instanceof AppError) ? err.statusCode : StatusCodes.INTERNAL_SERVER_ERROR;
  const message = err.message || 'Erreur interne du serveur';
  const errors = (err instanceof AppError) ? err.errors : undefined;
  res.status(statusCode).json({ message, ...(errors && { errors }) });
});

export default app;
