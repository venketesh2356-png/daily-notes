import client from './client';

export interface WorkspaceModuleResponse<T> {
  key: string;
  data: T | null;
  updatedAt: string | null;
}

export const workspaceApi = {
  getModule: async <T>(key: string): Promise<WorkspaceModuleResponse<T>> => {
    const res = await client.get<WorkspaceModuleResponse<T>>(`/workspace/${key}`);
    return res.data;
  },

  saveModule: async <T>(
    key: string,
    data: T
  ): Promise<WorkspaceModuleResponse<T>> => {
    const res = await client.put<WorkspaceModuleResponse<T>>(`/workspace/${key}`, {
      data,
    });
    return res.data;
  },
};
