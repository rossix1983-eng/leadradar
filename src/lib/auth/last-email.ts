// Remembers the last email used to sign in/up on this device, so the login
// page can pre-fill it and the user only types their password next time.
const KEY = "leadradar:last-email";

export function getLastEmail(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(KEY) ?? "";
}

export function setLastEmail(email: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(KEY, email);
}

export function clearLastEmail(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(KEY);
}
