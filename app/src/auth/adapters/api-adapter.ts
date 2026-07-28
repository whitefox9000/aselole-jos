import { api } from '@/lib/api';
import { AuthModel, UserModel } from '../lib/models';

/** Talks to the Express API that backs this app. */
export const ApiAdapter = {
  async login(email: string, password: string): Promise<AuthModel> {
    const response = await api.post<{ access_token: string; user: UserModel }>(
      '/auth/login',
      { email, password },
    );
    return { access_token: response.access_token };
  },

  async getCurrentUser(): Promise<UserModel | null> {
    const response = await api.get<{ user: UserModel }>('/auth/me');
    return response.user ?? null;
  },

  async updateProfile(payload: Partial<UserModel>): Promise<UserModel> {
    const response = await api.patch<{ user: UserModel }>('/auth/profile', {
      name: payload.name,
      phone: payload.phone,
      job_title: payload.job_title,
    });
    return response.user;
  },

  async changePassword(current_password: string, new_password: string) {
    await api.post('/auth/change-password', { current_password, new_password });
  },
};
