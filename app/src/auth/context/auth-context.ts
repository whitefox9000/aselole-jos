import { createContext, useContext } from 'react';
import { AuthModel, UserModel } from '@/auth/lib/models';

export const AuthContext = createContext<{
  loading: boolean;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  auth?: AuthModel;
  saveAuth: (auth: AuthModel | undefined) => void;
  user?: UserModel;
  setUser: React.Dispatch<React.SetStateAction<UserModel | undefined>>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  verify: () => Promise<void>;
  getUser: () => Promise<UserModel | null>;
  updateProfile: (userData: Partial<UserModel>) => Promise<UserModel>;
  changePassword: (current: string, next: string) => Promise<void>;
  /** True when the user's role grants the permission (or full access). */
  can: (permission: string) => boolean;
  isAdmin: boolean;
}>({
  loading: false,
  setLoading: () => {},
  saveAuth: () => {},
  setUser: () => {},
  login: async () => {},
  logout: () => {},
  verify: async () => {},
  getUser: async () => null,
  updateProfile: async () => ({}) as UserModel,
  changePassword: async () => {},
  can: () => false,
  isAdmin: false,
});

export function useAuth() {
  return useContext(AuthContext);
}
