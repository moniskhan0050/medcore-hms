import type { AuthUser } from '@medcore/types';
import { create } from 'zustand';

interface AuthState {
  user: AuthUser | null;
  setUser: (user: AuthUser | null) => void;
}

/** Client mirror of the signed-in user. Tokens never live here: they stay in httpOnly cookies. */
export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
}));
