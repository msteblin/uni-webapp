import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type ListingQuery } from './api';
import type { ListingFields } from './types';

const PAGE_SIZE = 20;

export const useMeta = () => useQuery({ queryKey: ['meta'], queryFn: api.meta, staleTime: Infinity });

export const useListings = (query: Omit<ListingQuery, 'limit' | 'offset'>) =>
  useInfiniteQuery({
    queryKey: ['listings', query],
    queryFn: ({ pageParam }) => api.listings({ ...query, limit: PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, page) => n + page.items.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
  });

export const useListing = (id: number) =>
  useQuery({ queryKey: ['listing', id], queryFn: () => api.listing(id), enabled: Number.isInteger(id) && id > 0 });

export const useSimilar = (id: number) => useQuery({ queryKey: ['similar', id], queryFn: () => api.similar(id) });

/** Отклики на публикацию — запрашиваются только её автором */
export const useListingResponses = (id: number, enabled: boolean) =>
  useQuery({ queryKey: ['responses', id], queryFn: () => api.responses(id), enabled });

export const useMyFavorites = () => useQuery({ queryKey: ['me', 'favorites'], queryFn: api.myFavorites });
export const useMyResponses = () => useQuery({ queryKey: ['me', 'responses'], queryFn: api.myResponses });
export const useMyListings = () => useQuery({ queryKey: ['me', 'listings'], queryFn: api.myListings });

/** После изменений обновляем всё, где видны публикации и их флаги */
function useRefreshListings() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all(
      ['listings', 'listing', 'similar', 'me', 'responses'].map((key) => queryClient.invalidateQueries({ queryKey: [key] })),
    );
}

export function useFavoriteMutation(id: number) {
  const refresh = useRefreshListings();
  return useMutation({
    mutationFn: (favorite: boolean) => api.setFavorite(id, favorite),
    // Возвращаем промис: кнопка остаётся в новом состоянии, пока данные перезагружаются
    onSettled: refresh,
  });
}

export function useResponseMutation(id: number) {
  const refresh = useRefreshListings();
  return useMutation({
    mutationFn: ({ respond, message }: { respond: boolean; message?: string }) =>
      respond ? api.respond(id, message) : api.withdrawResponse(id),
    onSettled: refresh,
  });
}

export function useCreateListing() {
  const refresh = useRefreshListings();
  return useMutation({ mutationFn: (fields: ListingFields) => api.createListing(fields), onSuccess: refresh });
}

export function useDeleteListing() {
  const queryClient = useQueryClient();
  const refresh = useRefreshListings();
  return useMutation({
    mutationFn: (id: number) => api.deleteListing(id),
    onSuccess: async (_, id) => {
      // Данные удалённой публикации больше не нужны: не перезапрашиваем их
      for (const key of ['listing', 'similar', 'responses']) queryClient.removeQueries({ queryKey: [key, id] });
      await refresh();
    },
  });
}
