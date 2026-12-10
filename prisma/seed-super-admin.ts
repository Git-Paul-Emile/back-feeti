/**
 * Seed du super administrateur seul (développement ET production).
 *   npm run seed:super-admin
 * Lit SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD / SUPER_ADMIN_NAME dans l'environnement.
 */
import 'dotenv/config';
import { prisma } from '../src/config/database.js';
import { seedSuperAdmin } from './seeds/superAdminSeeder.js';

seedSuperAdmin()
  .then(async (done) => {
    if (!done) process.exitCode = 1;
    // L'extension Prisma synchronise Firestore en arrière-plan : on lui laisse le temps de finir.
    await new Promise((resolve) => setTimeout(resolve, 5000));
  })
  .catch((error: unknown) => {
    console.error(`❌ ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
