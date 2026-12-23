import client from './client';
import type { User } from '../types';

interface AuthResponse {
  user: User;
  token: string;
  recoveryKey?: string;
}

export interface RecoveryKeyStatusResponse {
  configured: boolean;
  createdAt: string | null;
}

export function downloadRecoveryKeyFile(email: string, key: string): void {
  const text = [
    'Daily Notes — Personal Recovery Key',
    '===================================',
    `Account: ${email}`,
    `Recovery Key: ${key}`,
    `Saved At: ${new Date().toISOString()}`,
    '',
    'Keep this key somewhere safe (e.g. password manager or printed copy).',
    'Use it on the Sign In -> "Forgot password?" screen to reset your password.',
    'Note: resetting your password automatically rotates to a new Recovery Key.',
  ].join('\n');
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'daily-notes-recovery-key.txt';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

interface VerifyResponse {
  authenticated: boolean;
  userId: number;
  user: User;
}

export interface AuthConfigResponse {
  publicSignupEnabled: boolean;
  inviteCodeRequired: boolean;
  turnstileSiteKey?: string | null;
  googleClientId?: string | null;
  passwordSignupEnabled?: boolean;
}

export interface RegisterExtras {
  inviteCode?: string;
  website?: string;
  formRenderedAt?: number;
  turnstileToken?: string;
}

export interface UsageResponse {
  usedBytes: number;
  maxBytes: number | null;
  maxFileSizeBytes?: number;
  noteCount: number;
  maxNotes: number | null;
  percentUsed: number;
  unlimited?: boolean;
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
    extras?: RegisterExtras
  ): Promise<AuthResponse> => {
    const res = await client.post<AuthResponse>('/auth/register', {
      email,
      password,
      ...(extras?.inviteCode ? { inviteCode: extras.inviteCode } : {}),
      ...(extras?.website ? { website: extras.website } : {}),
      ...(extras?.formRenderedAt ? { formRenderedAt: extras.formRenderedAt } : {}),
      ...(extras?.turnstileToken ? { turnstileToken: extras.turnstileToken } : {}),
    });
    return res.data;
  },

  google: async (credential: string, inviteCode?: string): Promise<AuthResponse> => {
    const res = await client.post<AuthResponse>('/auth/google', { credential, inviteCode });
    return res.data;
  },

  verify: async (): Promise<VerifyResponse> => {
    const res = await client.get<VerifyResponse>('/auth/verify');
    return res.data;
  },

  changePassword: async (
    currentPassword: string,
    newPassword: string
  ): Promise<{ updated: boolean; token: string }> => {
    const res = await client.patch<{ updated: boolean; token: string }>(
      '/auth/password',
      { currentPassword, newPassword }
    );
    // The server ends every earlier login, including the one just used.
    localStorage.setItem('authToken', res.data.token);
    return res.data;
  },

  getRecoveryKeyStatus: async (): Promise<RecoveryKeyStatusResponse> => {
    const res = await client.get<RecoveryKeyStatusResponse>('/auth/recovery-key');
    return res.data;
  },

  regenerateRecoveryKey: async (
    password: string
  ): Promise<{ recoveryKey: string; createdAt: string }> => {
    const res = await client.post<{ recoveryKey: string; createdAt: string }>(
      '/auth/recovery-key/regenerate',
      { password }
    );
    return res.data;
  },

  resetWithRecoveryKey: async (
    email: string,
    recoveryKey: string,
    newPassword: string
  ): Promise<{ reset: boolean; recoveryKey: string }> => {
    const res = await client.post<{ reset: boolean; recoveryKey: string }>(
      '/auth/reset-with-recovery-key',
      { email, recoveryKey, newPassword }
    );
    return res.data;
  },

  deleteAccount: async (
    confirmation: { password: string } | { googleCredential: string }
  ): Promise<{ deleted: boolean }> => {
    const res = await client.delete<{ deleted: boolean }>('/auth/account', {
      data: confirmation,
    });
    return res.data;
  },

  exportAllData: async (): Promise<Record<string, unknown>> => {
    const res = await client.get<Record<string, unknown>>('/auth/export');
    return res.data;
  },
};
