import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type TranspileRequest, type TranspileResponse, type TranspileAllRequest, type TranspileAllResponse, type ValidateRequest, type ValidateResponse } from "@shared/routes";

// ============================================
// Transpile Mutation (single language)
// ============================================
export function useTranspile() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (data: TranspileRequest): Promise<TranspileResponse> => {
      const validated = api.transpile.input.parse(data);
      
      const res = await fetch(api.transpile.path, {
        method: api.transpile.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validated),
        credentials: "include",
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ message: 'Transpilation failed' }));
        throw new Error(errorData.message || 'Transpilation failed');
      }

      return api.transpile.responses[200].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.history.list.path] });
    },
  });
}

// ============================================
// Transpile All Mutation (all 3 languages)
// ============================================
export function useTranspileAll() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: TranspileAllRequest): Promise<TranspileAllResponse> => {
      const validated = api.transpileAll.input.parse(data);

      const res = await fetch(api.transpileAll.path, {
        method: api.transpileAll.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validated),
        credentials: "include",
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ message: 'Transpilation failed' }));
        throw new Error(errorData.message || 'Transpilation failed');
      }

      return api.transpileAll.responses[200].parse(await res.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [api.history.list.path] });
    },
  });
}

// ============================================
// Validate Mutation (Docker differential test)
// ============================================
export function useValidate() {
  return useMutation({
    mutationFn: async (data: ValidateRequest): Promise<ValidateResponse> => {
      const validated = api.validate.input.parse(data);

      const res = await fetch(api.validate.path, {
        method: api.validate.method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validated),
        credentials: "include",
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({ message: 'Validation failed' }));
        throw new Error(errorData.message || 'Validation failed');
      }

      return api.validate.responses[200].parse(await res.json());
    },
  });
}

// ============================================
// History Query
// ============================================
export function useHistory() {
  return useQuery({
    queryKey: [api.history.list.path],
    queryFn: async () => {
      const res = await fetch(api.history.list.path, { credentials: "include" });
      if (!res.ok) throw new Error('Failed to fetch history');
      return api.history.list.responses[200].parse(await res.json());
    },
  });
}
