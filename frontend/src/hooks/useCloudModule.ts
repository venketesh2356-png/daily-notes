import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { workspaceApi, type WorkspaceModuleResponse } from '../api/workspace';
import {
  enqueueOfflineWorkspaceModule,
  isNetworkError,
} from '../utils/offlineStore';

export function useCloudModule<T>(moduleKey: string, defaultValue: T) {
  const queryClient = useQueryClient();
  const storageKey = `daily-notes-mod-${moduleKey}`;

  const [localOverride, setLocalOverride] = useState<T | null>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  });
  const [syncing, setSyncing] = useState(false);
  const saveTimerRef = useRef<number | null>(null);

  const { data: serverResp, isLoading } = useQuery<WorkspaceModuleResponse<T>>({
    queryKey: ['workspace', moduleKey],
    queryFn: () => workspaceApi.getModule<T>(moduleKey),
    staleTime: 60_000,
  });

  const data: T = serverResp?.data ?? localOverride ?? defaultValue;
  const dataRef = useRef<T>(data);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  const setData = useCallback(
    (updater: T | ((prev: T) => T)) => {
      const prev = dataRef.current;
      const next =
        typeof updater === 'function'
          ? (updater as (p: T) => T)(prev)
          : updater;

      dataRef.current = next;
      setLocalOverride(next);
      queryClient.setQueryData<WorkspaceModuleResponse<T>>(
        ['workspace', moduleKey],
        (old) => ({
          key: moduleKey,
          data: next,
          updatedAt: old?.updatedAt ?? new Date().toISOString(),
        })
      );

      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore quota issues
      }

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }

      setSyncing(true);
      saveTimerRef.current = window.setTimeout(async () => {
        try {
          if (typeof navigator !== 'undefined' && !navigator.onLine) {
            await enqueueOfflineWorkspaceModule(moduleKey, next);
            return;
          }
          const saved = await workspaceApi.saveModule<T>(moduleKey, next);
          queryClient.setQueryData(['workspace', moduleKey], saved);
        } catch (err) {
          if (isNetworkError(err)) {
            await enqueueOfflineWorkspaceModule(moduleKey, next);
          }
        } finally {
          setSyncing(false);
        }
      }, 700);
    },
    [moduleKey, queryClient, storageKey]
  );

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  return {
    data,
    setData,
    isLoading,
    syncing,
    updatedAt: serverResp?.updatedAt ?? null,
  };
}
