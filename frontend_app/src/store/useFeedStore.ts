import { create } from 'zustand';
import { Post, GetNewsFeedResponse } from '../types/post';

interface FeedState {
  // Data
  posts: Post[];
  total: number;
  totalPages: number;

  // Pagination
  currentPage: number;
  pageSize: number;
  hasMore: boolean;

  // Loading states
  isLoading: boolean;
  isRefreshing: boolean;
  isLoadingMore: boolean;

  // Error
  error: string | null;

  // Actions
  setPosts: (posts: Post[]) => void;
  appendPosts: (posts: Post[]) => void;
  updatePost: (postId: string, updatedPost: Post) => void;
  removePost: (postId: string) => void;
  
  setLoading: (loading: boolean) => void;
  setRefreshing: (refreshing: boolean) => void;
  setLoadingMore: (loading: boolean) => void;
  setError: (error: string | null) => void;

  setPageInfo: (page: number, total: number, totalPages: number) => void;
  resetPagination: () => void;
  incrementPage: () => void;

  fetchNewsFeed: (page: number, limit: number, friendIds?: string[]) => Promise<void>;
  refreshFeed: (limit: number) => Promise<void>;
  loadMorePosts: (limit: number) => Promise<void>;
  clearFeed: () => void;
}

export const useFeedStore = create<FeedState>((set, get) => ({
  // Initial state
  posts: [],
  total: 0,
  totalPages: 0,
  currentPage: 1,
  pageSize: 10,
  hasMore: true,
  isLoading: false,
  isRefreshing: false,
  isLoadingMore: false,
  error: null,

  // Setters
  setPosts: (posts) => set({ posts }),
  appendPosts: (newPosts) => {
    const state = get();
    set({ posts: [...state.posts, ...newPosts] });
  },

  updatePost: (postId, updatedPost) => {
    const state = get();
    const updatedPosts = state.posts.map((post) =>
      post._id === postId ? updatedPost : post
    );
    set({ posts: updatedPosts });
  },

  removePost: (postId) => {
    const state = get();
    set({ posts: state.posts.filter((post) => post._id !== postId) });
  },

  setLoading: (isLoading) => set({ isLoading }),
  setRefreshing: (isRefreshing) => set({ isRefreshing }),
  setLoadingMore: (isLoadingMore) => set({ isLoadingMore }),
  setError: (error) => set({ error }),

  setPageInfo: (page, total, totalPages) => {
    set({
      currentPage: page,
      total,
      totalPages,
      hasMore: page < totalPages,
    });
  },

  resetPagination: () => {
    set({
      currentPage: 1,
      total: 0,
      totalPages: 0,
      hasMore: true,
      posts: [],
    });
  },

  incrementPage: () => {
    const state = get();
    if (state.currentPage < state.totalPages) {
      set({ currentPage: state.currentPage + 1 });
    }
  },

  // These are placeholder methods - actual implementation happens in component
  // using postService.getNewsFeed()
  fetchNewsFeed: async () => {},
  refreshFeed: async () => {},
  loadMorePosts: async () => {},
  clearFeed: () => set({ posts: [], currentPage: 1, total: 0, hasMore: false }),
}));
