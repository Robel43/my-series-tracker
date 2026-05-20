const KEY = 'st-user-name';

export function getUserName(): string {
  return (localStorage.getItem(KEY) || '').trim();
}

export function setUserName(name: string): void {
  const trimmed = name.trim().slice(0, 40);
  if (trimmed) localStorage.setItem(KEY, trimmed);
  else localStorage.removeItem(KEY);
}