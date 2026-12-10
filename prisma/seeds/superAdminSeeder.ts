import { adminUserService } from '../../src/services/adminUser.service.js';
import { passwordProblems } from '../../src/validators/adminUser.validator.js';

/**
 * Super administrateur défini par les variables d'environnement :
 *   SUPER_ADMIN_EMAIL, SUPER_ADMIN_PASSWORD, SUPER_ADMIN_NAME (facultatif)
 *   SUPER_ADMIN_RESET_PASSWORD=true pour réappliquer le mot de passe à un compte existant.
 * Aucun identifiant n'est écrit dans le code : le même seed sert en développement et en production.
 */
export async function seedSuperAdmin(): Promise<boolean> {
  const email = process.env.SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SUPER_ADMIN_PASSWORD ?? '';
  const name = process.env.SUPER_ADMIN_NAME?.trim() || 'Super Administrateur';

  if (!email || !password) {
    console.log('ℹ️  Super administrateur ignoré : SUPER_ADMIN_EMAIL et SUPER_ADMIN_PASSWORD non définis');
    return false;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('SUPER_ADMIN_EMAIL invalide');
  }
  const problems = passwordProblems(password, 'super_admin');
  if (problems.length > 0) {
    throw new Error(`SUPER_ADMIN_PASSWORD refusé : il faut ${problems.join(', ')}`);
  }

  const { user, created } = await adminUserService.ensureSuperAdmin({
    email,
    name,
    password,
    resetPassword: process.env.SUPER_ADMIN_RESET_PASSWORD === 'true',
  });
  console.log(`✅ Super administrateur ${created ? 'créé' : 'vérifié'} : ${user.email}`);
  return true;
}
