import { createContext, useContext, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { LoginInput, RegisterInput, UserDTO } from '@traceback/shared';
import { ApiClientError, apiRequest } from '../lib/apiClient';

interface AuthContextValue {
  user: UserDTO | null;
  isLoading: boolean;
  login: (input: LoginInput) => Promise<UserDTO>;
  register: (input: RegisterInput) => Promise<UserDTO>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const meQuery = useQuery({
    queryKey: ['auth-me'],
    queryFn: async () => {
      try {
        const res = await apiRequest<UserDTO>('/auth/me');
        return res.data ?? null;
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          return null;
        }
        throw err;
      }
    },
    retry: false
  });

  async function login(input: LoginInput): Promise<UserDTO> {
    const res = await apiRequest<UserDTO>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(input)
    });
    if (!res.data) throw new Error('Login failed');
    queryClient.setQueryData(['auth-me'], res.data);
    return res.data;
  }

  async function register(input: RegisterInput): Promise<UserDTO> {
    const res = await apiRequest<UserDTO>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(input)
    });
    if (!res.data) throw new Error('Registration failed');
    queryClient.setQueryData(['auth-me'], res.data);
    return res.data;
  }

  async function logout(): Promise<void> {
    await apiRequest('/auth/logout', { method: 'POST' });
    queryClient.setQueryData(['auth-me'], null);
    void queryClient.invalidateQueries();
  }

  return (
    <AuthContext.Provider
      value={{
        user: meQuery.data ?? null,
        isLoading: meQuery.isLoading,
        login,
        register,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
