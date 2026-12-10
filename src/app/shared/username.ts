export const USERNAME_MAX_LENGTH = 20;
export const USERNAME_FORMAT_MESSAGE = 'Nick inválido. Use de 3 a 20 letras, números ou _.';

export function normalizeUsername(value: string): string | null {
  const username = value.trim();
  return /^[A-Za-z0-9_]{3,20}$/.test(username) ? username.toLowerCase() : null;
}
