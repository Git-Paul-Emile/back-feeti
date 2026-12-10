import bcrypt from "bcrypt";
import { StatusCodes } from "http-status-codes";
import { prisma } from "../config/database.js";
import { fbAuth } from "../config/firebase-admin.js";
import { AppError } from "../utils/AppError.js";
import { isAdminRole, type AssignableRole, type CreateUserByAdminInput } from "../validators/adminUser.validator.js";

const BCRYPT_COST = 12;

/** Compte de connexion (Firebase Auth) : interface pour pouvoir le simuler dans les tests. */
export interface IdentityProvider {
  findUidByEmail(email: string): Promise<string | null>;
  createUser(input: { email: string; password: string; displayName: string }): Promise<string>;
  updateUser(uid: string, input: { password?: string; displayName?: string }): Promise<void>;
  deleteUser(uid: string): Promise<void>;
  setRoleClaim(uid: string, role: string): Promise<void>;
}

export const firebaseIdentityProvider: IdentityProvider = {
  async findUidByEmail(email) {
    try {
      return (await fbAuth.getUserByEmail(email)).uid;
    } catch (error: unknown) {
      if ((error as { code?: string }).code === "auth/user-not-found") return null;
      throw error;
    }
  },
  async createUser({ email, password, displayName }) {
    // emailVerified : compte créé par un administrateur, sans étape de vérification (choix assumé pour l'instant).
    return (await fbAuth.createUser({ email, password, displayName, emailVerified: true })).uid;
  },
  async updateUser(uid, input) {
    await fbAuth.updateUser(uid, input);
  },
  async deleteUser(uid) {
    await fbAuth.deleteUser(uid);
  },
  async setRoleClaim(uid, role) {
    await fbAuth.setCustomUserClaims(uid, { role });
  },
};

type Db = typeof prisma;

const publicUserSelect = { id: true, name: true, email: true, phone: true, role: true, createdAt: true, updatedAt: true } as const;

/** Seul un super administrateur peut attribuer un rôle d'administration ou modifier un administrateur. */
export function assertCanAssignRole(actorRole: string, targetRole: string, currentRole?: string): void {
  const touchesAdmin = isAdminRole(targetRole) || (currentRole !== undefined && isAdminRole(currentRole));
  if (touchesAdmin && actorRole !== "super_admin") {
    throw new AppError(
      "Seul un super administrateur peut attribuer ou modifier un rôle d'administration",
      StatusCodes.FORBIDDEN
    );
  }
}

export function createAdminUserService(db: Db = prisma, identity: IdentityProvider = firebaseIdentityProvider) {
  return {
    /**
     * Crée un compte (connexion Firebase + profil PostgreSQL) depuis le back-office.
     * Si l'écriture en base échoue, le compte Firebase créé est supprimé pour ne rien laisser à moitié.
     */
    async createUser(actorRole: string, input: CreateUserByAdminInput) {
      assertCanAssignRole(actorRole, input.role);

      if (await db.user.findUnique({ where: { email: input.email } })) {
        throw new AppError(
          "Un compte existe déjà avec cet e-mail. Modifiez son rôle depuis la liste des utilisateurs.",
          StatusCodes.CONFLICT,
          { email: "E-mail déjà utilisé" }
        );
      }
      if (await identity.findUidByEmail(input.email)) {
        throw new AppError(
          "Un compte de connexion existe déjà pour cet e-mail.",
          StatusCodes.CONFLICT,
          { email: "E-mail déjà utilisé" }
        );
      }

      const uid = await identity.createUser({ email: input.email, password: input.password, displayName: input.name });
      try {
        const user = await db.user.create({
          data: {
            name: input.name,
            email: input.email,
            phone: input.phone || null,
            passwordHash: await bcrypt.hash(input.password, BCRYPT_COST),
            role: input.role,
            firebaseUid: uid,
          },
          select: publicUserSelect,
        });
        await identity.setRoleClaim(uid, user.role);
        return user;
      } catch (error) {
        await identity.deleteUser(uid).catch(() => undefined);
        throw error;
      }
    },

    /**
     * Garantit l'existence du super administrateur défini par les variables d'environnement (seed).
     * Idempotent : sans resetPassword, un compte existant garde son mot de passe.
     */
    async ensureSuperAdmin(input: { email: string; name: string; password: string; resetPassword: boolean }) {
      const existing = await db.user.findUnique({ where: { email: input.email } });

      let uid = existing?.firebaseUid ?? (await identity.findUidByEmail(input.email));
      if (!uid) {
        uid = await identity.createUser({ email: input.email, password: input.password, displayName: input.name });
      } else if (!existing || input.resetPassword) {
        await identity.updateUser(uid, { password: input.password, displayName: input.name });
      }

      const user = existing
        ? await db.user.update({
            where: { id: existing.id },
            data: {
              role: "super_admin",
              firebaseUid: uid,
              ...(input.resetPassword && { passwordHash: await bcrypt.hash(input.password, BCRYPT_COST) }),
            },
            select: publicUserSelect,
          })
        : await db.user.create({
            data: {
              name: input.name,
              email: input.email,
              passwordHash: await bcrypt.hash(input.password, BCRYPT_COST),
              role: "super_admin",
              firebaseUid: uid,
            },
            select: publicUserSelect,
          });

      await identity.setRoleClaim(uid, "super_admin");
      return { user, created: !existing };
    },
  };
}

export const adminUserService = createAdminUserService();
export type { AssignableRole };
