"use client";

import { useState, useCallback } from "react";
import useSWR, { mutate as globalMutate } from "swr";
import { useToast } from "@/context/ToastContext";
import { ApiError } from "@/lib/api";

/**
 * useApi: SWR wrapper for GET requests with caching, deduplication, and error formatting
 * @param {string|Array|Function|null} key - SWR cache key / endpoint
 * @param {Function} fetcher - Async function returning data
 * @param {Object} options - SWR options
 */
export function useApi(key, fetcher, options = {}) {
  const { data, error, isLoading, isValidating, mutate } = useSWR(
    key,
    fetcher,
    {
      revalidateOnFocus: false, // Prevent jarring refreshes when switching tabs
      shouldRetryOnError: false,
      ...options,
    }
  );

  return {
    data: data?.data !== undefined ? data.data : data,
    meta: data?.meta,
    fullResponse: data,
    error,
    loading: isLoading,
    validating: isValidating,
    refetch: mutate,
  };
}

/**
 * useMutation: Helper for POST, PUT, PATCH, DELETE operations
 * - Handles loading state
 * - Triggers toast notifications automatically on success and error
 * - Invalidates affected SWR query keys to re-render UI immediately
 * @param {Function} mutationFn - Async function executing the mutation
 * @param {Object} options - Configuration options
 */
export function useMutation(mutationFn, options = {}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const toast = useToast();

  const execute = useCallback(
    async (...args) => {
      setLoading(true);
      setError(null);
      try {
        const result = await mutationFn(...args);

        // Show success toast
        if (options.successMessage) {
          const msg =
            typeof options.successMessage === "function"
              ? options.successMessage(result)
              : options.successMessage;
          toast.success(msg);
        }

        // Invalidate SWR cache keys
        if (options.invalidateKeys) {
          const keys = Array.isArray(options.invalidateKeys)
            ? options.invalidateKeys
            : [options.invalidateKeys];
          keys.forEach((k) => {
            if (typeof k === "function") {
              globalMutate(k);
            } else {
              globalMutate(k);
            }
          });
        }

        if (options.onSuccess) {
          options.onSuccess(result);
        }

        return result;
      } catch (err) {
        setError(err);

        // Format and display error message
        let errorMsg = options.errorMessage || err.message || "Operation failed";
        if (err instanceof ApiError && err.fieldErrors && err.fieldErrors.length > 0) {
          // If there are field errors, provide a helpful summary toast
          errorMsg = err.message || "Please check the highlighted fields";
        }

        if (options.showErrorToast !== false) {
          toast.error(errorMsg);
        }

        if (options.onError) {
          options.onError(err);
        }

        throw err;
      } finally {
        setLoading(false);
      }
    },
    [mutationFn, options, toast]
  );

  const reset = useCallback(() => {
    setError(null);
    setLoading(false);
  }, []);

  return {
    mutate: execute,
    loading,
    error,
    reset,
  };
}

export { globalMutate };
export default useApi;

