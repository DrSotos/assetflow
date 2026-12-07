import { useEffect, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Boxes, LogIn } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useAuth } from './AuthContext';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { FieldError, Input } from '@/components/ui/FormControls';
import { API_BASE_URL, extractErrorMessage } from '@/services/apiClient';

const credentialsSchema = z.object({
  username: z.string().trim().min(1, 'Enter your username or email.').max(255),
  password: z.string().min(1, 'Enter your password.').max(128),
});

export default function Login() {
  const { login, isLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');
  const warmupStarted = useRef(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof credentialsSchema>>({
    resolver: zodResolver(credentialsSchema),
  });

  useEffect(() => {
    if (warmupStarted.current || !API_BASE_URL.startsWith('https://')) return;

    warmupStarted.current = true;
    const readinessUrl = new URL('/actuator/health/readiness', API_BASE_URL);
    // Start the hosted API while the user is filling in the form.
    void fetch(readinessUrl, { mode: 'no-cors', credentials: 'omit', cache: 'no-store' }).catch(() => undefined);
  }, []);

  const submit = handleSubmit(async values => {
    setError('');
    try {
      await login(values.username, values.password);
      const target: unknown = location.state?.from;
      navigate(typeof target === 'string' && target.startsWith('/') && !target.startsWith('//') ? target : '/', { replace: true });
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Unable to sign in.'));
    }
  });

  return <main className="grid min-h-screen place-items-center bg-background px-5 py-12">
    <div className="w-full max-w-sm">
      <div className="mb-6 flex items-center justify-center gap-2 text-xl font-semibold tracking-tight">
        <span className="rounded-lg bg-primary p-2 text-primary-foreground"><Boxes size={22} /></span>AssetFlow
      </div>
      <Card className="p-6 sm:p-8">
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <form className="mt-6 space-y-4" noValidate onSubmit={submit}>
          <div className="space-y-1.5"><label className="text-sm font-medium" htmlFor="login-name">Username or email</label>
            <Input required id="login-name" autoComplete="username" maxLength={255} aria-invalid={Boolean(errors.username)}
              aria-describedby={errors.username ? 'username-error' : undefined} {...register('username')} />
            <FieldError id="username-error" message={errors.username?.message} />
          </div>
          <div className="space-y-1.5"><label className="text-sm font-medium" htmlFor="login-password">Password</label>
            <Input required id="login-password" type="password" autoComplete="current-password" maxLength={128} aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'password-error' : undefined} {...register('password')} />
            <FieldError id="password-error" message={errors.password?.message} />
          </div>
          {error && <p role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
          <Button className="w-full" disabled={isSubmitting || isLoading} type="submit"><LogIn size={16} />{isSubmitting ? 'Signing in…' : 'Sign in'}</Button>
        </form>
      </Card>
    </div>
  </main>;
}
