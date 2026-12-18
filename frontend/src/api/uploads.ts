import client from './client';

export interface UploadStatusResponse {
  configured: boolean;
  maxSizeBytes: number;
  allowedTypes: string[];
}

export interface PresignResponse {
  uploadUrl: string;
  publicUrl: string;
  key: string;
  expiresIn: number;
}

export const uploadsApi = {
  getStatus: async (): Promise<UploadStatusResponse> => {
    const res = await client.get<UploadStatusResponse>('/uploads/status');
    return res.data;
  },

  presignUpload: async (data: {
    filename: string;
    contentType: string;
    sizeBytes: number;
  }): Promise<PresignResponse> => {
    const res = await client.post<PresignResponse>('/uploads/presign', data);
    return res.data;
  },

  uploadFile: async (file: File): Promise<string> => {
    const presigned = await uploadsApi.presignUpload({
      filename: file.name,
      contentType: file.type || 'application/octet-stream',
      sizeBytes: file.size,
    });

    const uploadRes = await fetch(presigned.uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': file.type || 'application/octet-stream',
      },
      body: file,
    });

    if (!uploadRes.ok) {
      throw new Error(`Upload failed with status ${uploadRes.status}`);
    }

    return presigned.publicUrl;
  },
};
