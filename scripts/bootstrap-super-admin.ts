/**
 * Création du PREMIER super administrateur de Fééti Store (amorçage unique).
 *
 *   npm run admin:bootstrap -- --email prenom.nom@exemple.com --name "Prénom Nom"
 *
 * - Refuse de s'exécuter si un super administrateur existe déjà : les suivants
 *   devront être créés depuis le back-office (invitations), jamais par script.
 * - Le mot de passe est saisi au clavier, masqué, jamais passé en argument ni affiché.
 * - Crée (ou relie) le compte Firebase Auth utilisé pour la connexion et le compte PostgreSQL.
 * - À lancer depuis un poste de confiance avec les variables de PRODUCTION
 *   (DATABASE_URL, FIREBASE_SERVICE_ACCOUNT_JSON) définies uniquement pour cette session.
 */
import "dotenv/config";
import bcrypt from "bcrypt";
import { prisma, connectToDatabase } from "../src/config/database.js";
import { fbAuth } from "../src/config/firebase-admin.js";
import { askHidden, askYesNo, parseArgs, validateAdminPassword } from "./lib/adminBootstrap.js";

const BCRYPT_COST = 12;

async function main() {
  const { email, name } = parseArgs(process.argv.slice(2));
  await connectToDatabase();

  const existingSuperAdmins = await prisma.user.count({ where: { role: "super_admin" } });
  if (existingSuperAdmins > 0) {
    throw new Error(
      `${existingSuperAdmins} super administrateur(s) existe(nt) déjà. Ce script ne sert qu'à créer le premier.`
    );
  }

  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    const ok = await askYesNo(
      `Un compte existe déjà pour ${email} (rôle actuel : ${existingUser.role}). Le promouvoir super administrateur ?`
    );
    if (!ok) throw new Error("Annulé.");
  }

  const password = await askHidden("Mot de passe (12 caractères min., majuscule, chiffre, symbole) : ");
  validateAdminPassword(password, email);
  const confirmation = await askHidden("Confirmer le mot de passe : ");
  if (password !== confirmation) throw new Error("Les mots de passe ne correspondent pas.");

  // Compte Firebase Auth (la connexion de Fééti Store passe par Firebase).
  let firebaseUid: string;
  try {
    const fbUser = await fbAuth.getUserByEmail(email);
    await fbAuth.updateUser(fbUser.uid, { password, displayName: name, emailVerified: true, disabled: false });
    firebaseUid = fbUser.uid;
  } catch (error: unknown) {
    if ((error as { code?: string }).code !== "auth/user-not-found") throw error;
    const fbUser = await fbAuth.createUser({ email, password, displayName: name, emailVerified: true });
    firebaseUid = fbUser.uid;
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const user = existingUser
    ? await prisma.user.update({
        where: { id: existingUser.id },
        data: { role: "super_admin", firebaseUid, passwordHash, name: existingUser.name || name },
      })
    : await prisma.user.create({
        data: { name, email, passwordHash, role: "super_admin", firebaseUid },
      });

  await fbAuth.setCustomUserClaims(firebaseUid, { role: user.role });
  // Toutes les sessions Firebase antérieures de ce compte sont invalidées.
  await fbAuth.revokeRefreshTokens(firebaseUid);

  // L'extension Prisma synchronise Firestore en arrière-plan : on lui laisse le temps de finir.
  await new Promise((resolve) => setTimeout(resolve, 5000));
  console.log(`\nSuper administrateur prêt : ${user.email}`);
  console.log("Connexion : https://admin.feetistore.com/login");
}

main()
  .catch((error: unknown) => {
    console.error(`\nÉchec : ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
