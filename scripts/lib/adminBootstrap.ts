/** Outils communs aux scripts d'amorçage administrateur : arguments, saisie masquée, règles de mot de passe. */
import { createInterface } from "node:readline";

export function parseArgs(argv: string[]): { email: string; name: string } {
  const value = (flag: string) => {
    const index = argv.indexOf(flag);
    return index >= 0 ? argv[index + 1]?.trim() : undefined;
  };
  const email = value("--email")?.toLowerCase();
  const name = value("--name");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !name) {
    throw new Error('Usage : --email adresse@exemple.com --name "Prénom Nom"');
  }
  return { email, name };
}

/** Saisie au clavier sans écho (le mot de passe n'apparaît ni à l'écran ni dans l'historique). */
export function askHidden(question: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    if (!stdin.isTTY) {
      reject(new Error("Lancez ce script dans un terminal interactif."));
      return;
    }
    process.stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let input = "";
    const onData = (char: string) => {
      if (char === "\r" || char === "\n" || char === "\u0004") {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener("data", onData);
        process.stdout.write("\n");
        resolve(input);
      } else if (char === "\u0003") {
        stdin.setRawMode(false);
        process.stdout.write("\n");
        reject(new Error("Annulé."));
      } else if (char === "\u007f" || char === "\b") {
        input = input.slice(0, -1);
      } else {
        input += char;
      }
    };
    stdin.on("data", onData);
  });
}

export function askYesNo(question: string): Promise<boolean> {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) =>
    rl.question(`${question} (oui/non) `, (answer) => {
      rl.close();
      resolve(answer.trim().toLowerCase() === "oui");
    })
  );
}

export function validateAdminPassword(password: string, email: string): void {
  const problems: string[] = [];
  if (password.length < 12) problems.push("au moins 12 caractères");
  if (!/[A-Z]/.test(password)) problems.push("une majuscule");
  if (!/[a-z]/.test(password)) problems.push("une minuscule");
  if (!/[0-9]/.test(password)) problems.push("un chiffre");
  if (!/[^A-Za-z0-9]/.test(password)) problems.push("un symbole");
  const localPart = (email.split("@")[0] ?? "").toLowerCase();
  if (localPart && password.toLowerCase().includes(localPart)) {
    problems.push("ne pas contenir l'identifiant de l'e-mail");
  }
  if (problems.length > 0) throw new Error(`Mot de passe refusé : il faut ${problems.join(", ")}.`);
}
