import { PropsWithChildren, useCallback, useState } from 'react';
import { ApiAdapter } from '@/auth/adapters/api-adapter';
import { AuthContext } from '@/auth/context/auth-context';
import * as authHelper from '@/auth/lib/helpers';
import { AuthModel, UserModel } from '@/auth/lib/models';

export function AuthProvider({ children }: PropsWithChildren) {
  const [loading, setLoading] = useState(true);
  const [auth, setAuth] = useState<AuthModel | undefined>(authHelper.getAuth());
  const [currentUser, setCurrentUser] = useState<UserModel | undefined>();

  const saveAuth = useCallback((next: AuthModel | undefined) => {
    setAuth(next);
    if (next) {
      authHelper.setAuth(next);
    } else {
      authHelper.removeAuth();
    }
  }, []);

  const getUser = useCallback(() => ApiAdapter.getCurrentUser(), []);

  const verify = useCallback(async () => {
    if (!authHelper.getAuth()?.access_token) {
      setCurrentUser(undefined);
      return;
    }
    try {
      const user = await ApiAdapter.getCurrentUser();
      setCurrentUser(user || undefined);
    } catch {
      saveAuth(undefined);
      setCurrentUser(undefined);
    }
  }, [saveAuth]);

  const login = useCallback(
    async (email: string, password: string) => {
      try {
        saveAuth(await ApiAdapter.login(email, password));
        setCurrentUser((await ApiAdapter.getCurrentUser()) || undefined);
      } catch (error) {
        saveAuth(undefined);
        throw error;
      }
    },
    [saveAuth],
  );

  const logout = useCallback(() => {
    saveAuth(undefined);
    setCurrentUser(undefined);
  }, [saveAuth]);

  const updateProfile = useCallback(async (userData: Partial<UserModel>) => {
    const user = await ApiAdapter.updateProfile(userData);
    setCurrentUser(user);
    return user;
  }, []);

  const changePassword = useCallback(
    (current: string, next: string) => ApiAdapter.changePassword(current, next),
    [],
  );

  const can = useCallback(
    (permission: string) =>
      !!currentUser &&
      (currentUser.permissions.includes('*') ||
        currentUser.permissions.includes(permission)),
    [currentUser],
  );

  return (
    <AuthContext.Provider
      value={{
        loading,
        setLoading,
        auth,
        saveAuth,
        user: currentUser,
        setUser: setCurrentUser,
        login,
        logout,
        verify,
        getUser,
        updateProfile,
        changePassword,
        can,
        isAdmin: currentUser?.is_admin === true,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
