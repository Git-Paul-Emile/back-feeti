import 'dotenv/config';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { seedCategories } from './seeds/categorySeeder.js';
import { seedUsers } from './seeds/userSeeder.js';
import { seedEvents } from './seeds/eventSeeder.js';
import { seedCountries } from './seeds/countrySeeder.js';
import { seedDeals } from './seeds/dealSeeder.js';
import { seedDealCategories } from './seeds/dealCategorySeeder.js';
import { seedLeisureCategories } from './seeds/leisureCategorySeeder.js';
import { seedLeisureItems } from './seeds/leisureSeeder.js';
import { seedBlogCategories } from './seeds/blogCategorySeeder.js';
import { seedBlogPosts } from './seeds/blogPostSeeder.js';
import { seedDeliveryZones } from './seeds/deliveryZoneSeeder.js';
import { seedDeliveryCities } from './seeds/deliveryCitySeeder.js';
import { seedPromotions } from './seeds/promotionSeeder.js';
import { seedSuperAdmin } from './seeds/superAdminSeeder.js';

const prisma = new PrismaClient();

async function main() {
  // Ce seed crée des comptes de test aux mots de passe connus : jamais en production.
  // En production, seul « npm run seed:super-admin » doit être lancé.
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seed de démonstration refusé en production. Utilisez npm run seed:super-admin.');
  }
  console.log('🌱 Démarrage du seeding...');

  await seedCountries(prisma);
  await seedCategories(prisma);
  const { organizer, admin } = await seedUsers(prisma);
  await seedEvents(prisma, organizer.id);
  await seedDealCategories(prisma);
  // Loisirs en premier — les deals y font référence via leisureItemId
  await seedLeisureCategories(prisma);
  await seedLeisureItems(prisma, admin.id);
  await seedDeals(prisma, admin.id);
  await seedBlogCategories(prisma);
  await seedBlogPosts(prisma, admin.id);
  const zoneIdMap = await seedDeliveryZones(prisma);
  await seedDeliveryCities(prisma, zoneIdMap);

  // En dernier : les promotions ont besoin d'événements déjà publiés en base.
  // Sans cette étape, le hero slider (pack OR), l'ArgentSlider et la section
  // « Événements à la une » (pack BRONZE) restent VIDES sur la page d'accueil.
  await seedPromotions(prisma);

  // Super administrateur (si SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD sont définis dans .env)
  await seedSuperAdmin();

  console.log('');
  console.log('🎉 Seeding terminé !');
}

main()
  .catch((e) => {
    console.error('❌ Erreur seeding:', e);
    throw e;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
