import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, Loader2, Shield } from 'lucide-react';
import {
  LoginSchema,
  RegisterSchema,
  type LoginInput,
  type RegisterInput
} from '@traceback/shared';
import { useAuth } from '../hooks/useAuth';

export function AuthPage() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [authError, setAuthError] = useState<string | null>(null);
  const { login, register: registerUser } = useAuth();
  const navigate = useNavigate();

  const loginForm = useForm<LoginInput>({
    resolver: zodResolver(LoginSchema)
  });

  const registerForm = useForm<RegisterInput>({
    resolver: zodResolver(RegisterSchema)
  });

  async function handleLogin(values: LoginInput) {
    setAuthError(null);
    try {
      await login(values);
      navigate('/');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed');
    }
  }

  async function handleRegister(values: RegisterInput) {
    setAuthError(null);
    try {
      await registerUser(values);
      navigate('/');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Registration failed');
    }
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <div className="rounded-xl border border-surface-border bg-surface p-6 space-y-5">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-300">
            <Shield className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">
              {mode === 'login' ? 'Sign In to TRACEBACK AI' : 'Create Investigator Account'}
            </h1>
            <p className="text-xs text-slate-400">
              Protected by httpOnly cookies and CSRF verification
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 rounded-lg border border-surface-border bg-canvas p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setAuthError(null);
            }}
            className={`rounded-md py-1.5 text-sm font-medium ${
              mode === 'login' ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setAuthError(null);
            }}
            className={`rounded-md py-1.5 text-sm font-medium ${
              mode === 'register'
                ? 'bg-cyan-500/20 text-cyan-300'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            Register
          </button>
        </div>

        {authError && (
          <div
            className="flex items-center gap-2 rounded-lg border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200"
            role="alert"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />
            <span>{authError}</span>
          </div>
        )}

        {mode === 'login' ? (
          <form onSubmit={loginForm.handleSubmit(handleLogin)} className="space-y-4" noValidate>
            <div>
              <label htmlFor="login-email" className="block text-sm font-medium text-slate-200">
                Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                {...loginForm.register('email')}
                className="mt-1.5 w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2 text-sm text-white"
              />
              {loginForm.formState.errors.email && (
                <p className="mt-1 text-xs text-red-400">
                  {loginForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="login-password" className="block text-sm font-medium text-slate-200">
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                {...loginForm.register('password')}
                className="mt-1.5 w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2 text-sm text-white"
              />
              {loginForm.formState.errors.password && (
                <p className="mt-1 text-xs text-red-400">
                  {loginForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={loginForm.formState.isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              {loginForm.formState.isSubmitting && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              Sign In
            </button>
          </form>
        ) : (
          <form
            onSubmit={registerForm.handleSubmit(handleRegister)}
            className="space-y-4"
            noValidate
          >
            <div>
              <label htmlFor="reg-name" className="block text-sm font-medium text-slate-200">
                Full Name
              </label>
              <input
                id="reg-name"
                type="text"
                autoComplete="name"
                {...registerForm.register('name')}
                className="mt-1.5 w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2 text-sm text-white"
              />
              {registerForm.formState.errors.name && (
                <p className="mt-1 text-xs text-red-400">
                  {registerForm.formState.errors.name.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-email" className="block text-sm font-medium text-slate-200">
                Email
              </label>
              <input
                id="reg-email"
                type="email"
                autoComplete="email"
                {...registerForm.register('email')}
                className="mt-1.5 w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2 text-sm text-white"
              />
              {registerForm.formState.errors.email && (
                <p className="mt-1 text-xs text-red-400">
                  {registerForm.formState.errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="reg-password" className="block text-sm font-medium text-slate-200">
                Password (min 8 characters)
              </label>
              <input
                id="reg-password"
                type="password"
                autoComplete="new-password"
                {...registerForm.register('password')}
                className="mt-1.5 w-full rounded-lg border border-surface-border bg-canvas px-3.5 py-2 text-sm text-white"
              />
              {registerForm.formState.errors.password && (
                <p className="mt-1 text-xs text-red-400">
                  {registerForm.formState.errors.password.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={registerForm.formState.isSubmitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              {registerForm.formState.isSubmitting && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              Create Account
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
