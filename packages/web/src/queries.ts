import { QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { FactoryConfig } from "@orca-software-factory/core";
import { api } from "./api.ts";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: 1,
    },
  },
});

export function useDoctor() {
  return useQuery({ queryKey: ["doctor"], queryFn: api.getDoctor });
}

export function useDiscovery() {
  return useQuery({ queryKey: ["discovery"], queryFn: api.getDiscovery });
}

export function useBlueprints() {
  return useQuery({ queryKey: ["blueprints"], queryFn: api.getBlueprints });
}

export function useFactories() {
  return useQuery({ queryKey: ["factories"], queryFn: api.getFactories });
}

export function useFactory(id: string | null) {
  return useQuery({
    queryKey: ["factory", id],
    queryFn: () => api.getFactory(id!),
    enabled: Boolean(id),
  });
}

export function useRuns() {
  return useQuery({
    queryKey: ["runs"],
    queryFn: api.getRuns,
    refetchInterval: 10_000,
  });
}

export function useRunTerminal(
  handle: string | undefined,
  opts: { screen: boolean; enabled: boolean; live: boolean },
) {
  return useQuery({
    queryKey: ["run-terminal", handle, opts.screen],
    queryFn: () => api.getRunTerminal(handle!, { screen: opts.screen, limit: 300 }),
    enabled: Boolean(handle && opts.enabled),
    refetchInterval: opts.live ? 2500 : false,
    staleTime: 1000,
    retry: false,
  });
}

export function useRunWorktree(path: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ["run-worktree", path],
    queryFn: () => api.getRunWorktree(path!),
    enabled: Boolean(path && enabled),
    staleTime: 10_000,
    retry: false,
  });
}

export function useSaveFactory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (config: FactoryConfig) => api.saveFactory(config),
    onSuccess: (res) => {
      qc.invalidateQueries({ queryKey: ["factories"] });
      qc.invalidateQueries({ queryKey: ["factory", res.factory.config.id] });
    },
  });
}

export function useApplyFactory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.applyFactory(id),
    onSuccess: (_res, id) => {
      qc.invalidateQueries({ queryKey: ["factories"] });
      qc.invalidateQueries({ queryKey: ["factory", id] });
      qc.invalidateQueries({ queryKey: ["runs"] });
    },
  });
}

export function useRunFactory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.runFactory(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["runs"] });
    },
  });
}

export function useToggleFactory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, enabled }: { id: string; enabled: boolean }) => api.toggleFactory(id, enabled),
    onSuccess: (_res, vars) => {
      qc.invalidateQueries({ queryKey: ["factories"] });
      qc.invalidateQueries({ queryKey: ["factory", vars.id] });
    },
  });
}

export function useDeleteFactory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, removeFromOrca }: { id: string; removeFromOrca: boolean }) =>
      api.deleteFactory(id, removeFromOrca),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["factories"] });
      qc.invalidateQueries({ queryKey: ["runs"] });
    },
  });
}

export function useExportFactory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.exportFactory(id),
    onSuccess: (_res, id) => {
      qc.invalidateQueries({ queryKey: ["factories"] });
      qc.invalidateQueries({ queryKey: ["factory", id] });
    },
  });
}

export function useImportFactory() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (repoPath: string) => api.importFactory(repoPath),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["factories"] });
    },
  });
}

export function useOpenRunWorktree() {
  return useMutation({
    mutationFn: (workspaceId: string) => api.openRunWorktree(workspaceId),
  });
}

export function useCancelRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ automationId, runId }: { automationId: string; runId: string }) =>
      api.cancelRun(automationId, runId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["runs"] });
    },
  });
}
