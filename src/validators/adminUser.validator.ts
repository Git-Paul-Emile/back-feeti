import { z } from "zod";

/** Rôles attribuables depuis le back-office. */
export const ASSIGNABLE_ROLES = ["user", "organizer", "moderator", "admin", "super_admin"] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

/** Rôles d'administration : seuls les super administrateurs peuvent les attribuer. */
export const ADMIN_ROLES: readonly AssignableRole[] = ["moderator", "admin", "super_admin"];

export function isAdminRole(role: string): boolean {
  return (ADMIN_ROLES as readonly string[]).includes(role);
}

/**
 * Règles de mot de passe. Les comptes d'administration exigent davantage
 * (12 caractères et un symbole) que les comptes utilisateurs.
 */
export function passwordProblems(password: string, role: string): string[] {
  const problems: string[] = [];
  const adminRole = isAdminRole(role);
  if (password.length < (adminRole ? 12 : 8)) problems.push(`au moins ${adminRole ? 12 : 8} caractères`);
  if (!/[A-Z]/.test(password)) problems.push("une majuscule");
  if (!/[0-9]/.test(password)) problems.push("un chiffre");
  if (adminRole && !/[a-z]/.test(password)) problems.push("une minuscule");
  if (adminRole && !/[^A-Za-z0-9]/.test(password)) problems.push("un symbole");
  return problems;
}

export const createUserByAdminSchema = z
  .object({
    name: z.string().trim().min(2, "Nom requis (min. 2 caractères)").max(80),
    email: z.string().trim().toLowerCase().email("Adresse email invalide"),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9]{8,15}$/, "Numéro invalide (8 à 15 chiffres)")
      .optional()
      .or(z.literal("")),
    password: z.string().max(128),
    role: z.enum(ASSIGNABLE_ROLES, { message: "Rôle invalide" }),
  })
  .superRefine((data, ctx) => {
    const problems = passwordProblems(data.password, data.role);
    if (problems.length > 0) {
      ctx.addIssue({ code: "custom", path: ["password"], message: `Il faut ${problems.join(", ")}` });
    }
  });

export const updateUserRoleSchema = z.object({
  role: z.enum(ASSIGNABLE_ROLES, { message: "Rôle invalide" }),
});

export type CreateUserByAdminInput = z.infer<typeof createUserByAdminSchema>;
