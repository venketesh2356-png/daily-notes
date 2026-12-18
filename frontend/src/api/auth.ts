import client from './client';
import type { User } from '../types';

interface AuthResponse {
  user: User;
  token: string;
}

interface VerifyResponse {
  authenticated: boolean;
  userId: number;
  user: User;
}

export interface AuthConfigResponse {
  publicSignupEnabled: boolean;
  inviteCodeRequired: boolean;
}

export interface UsageResponse {
  usedBytes: number;
  maxBytes: number;
  noteCount: number;
  maxNotes: number;
  percentUsed: number;
}

export const authApi = {
  getConfig: async (): Promise<AuthConfigResponse> => {
    const res = await client.get<AuthConfigResponse>('/auth/config');
    return res.data;
  },

  getUsage: async (): Promise<UsageResponse> => {
    const res = await client.get<UsageResponse>('/auth/usage');
    return res.data;
  },

  login: async (email: string, password: string): Promise<AuthResponse> => {
    const res = await client.post<AuthResponse>('/auth/login', { email, password });
    return res.data;
  },

  register: async (
    email: string,
    password: string,
    inviteCode?: string
  ): Promise<AuthResponse> => {
    const res = await client.post<AuthResponse>('/auth/register', {
      email,
      password,
      ...(inviteCode ? { inviteCode } : {}),
    });
    return res.data;
  },

  verify: async (): Promise<VerifyResponse> => {
    const res = await client.get<VerifyResponse>('/auth/verify');
    return res.data;
  },

  changePassword: async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ updated: boolean }> => {
    const res = await client.patch<{ updated: boolean }>('/auth/password', {
      currentPassword,
      newPassword,
    });
    return res.data;
  },

  deleteAccount: async (password: string): Promise<{ deleted: boolean }> => {
    const res = await client.delete<{ deleted: boolean }>('/auth/account', {
      data: { password },
    });
    return res.data;
  },

  exportAllData: async (): Promise<Record<string, unknown>> => {
    const res = await client.get<Record<string, unknown>>('/auth/export');
    return res.data;
  },
};
