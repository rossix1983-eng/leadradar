export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function validateLoginForm(i: {
  email: string;
  password: string;
}): string | null {
  if (!isValidEmail(i.email)) return "Saisissez une adresse email valide.";
  if (!i.password) return "Saisissez votre mot de passe.";
  return null;
}

export function validateRegisterForm(i: {
  name: string;
  email: string;
  password: string;
  confirm: string;
}): string | null {
  if (!i.name.trim()) return "Indiquez votre nom.";
  if (!isValidEmail(i.email)) return "Saisissez une adresse email valide.";
  if (i.password.length < 8)
    return "Le mot de passe doit contenir au moins 8 caractères.";
  if (i.password !== i.confirm) return "Les mots de passe ne correspondent pas.";
  return null;
}
