export const TOKEN_STORAGE_KEY = 'token';
export const AUTH_SESSION_INVALIDATED_EVENT = 'wrj:auth-session-invalidated';

export const getStoredToken = (): string | null => localStorage.getItem(TOKEN_STORAGE_KEY);

export const setStoredToken = (token: string) => {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
};

export const notifyAuthSessionInvalidated = () => {
  window.dispatchEvent(new CustomEvent(AUTH_SESSION_INVALIDATED_EVENT));
};

export const clearStoredToken = (options?: { emit?: boolean }) => {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  if (options?.emit !== false) {
    notifyAuthSessionInvalidated();
  }
};
