import { useEffect, useState, type FormEvent } from 'react';
import { X } from 'lucide-react';
import type { User } from 'firebase/auth';

type FormMode = 'login' | 'register' | 'reset' | 'link';

export interface AuthDialogProps {
  user: User | null;
  onClose: () => void;
  onGoogle: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<boolean>;
  onEmailRegister: (email: string, password: string) => Promise<void>;
  onPasswordReset: (email: string) => Promise<void>;
  onResendVerification: () => Promise<void>;
  onCheckVerification: () => Promise<boolean>;
  onLinkPassword: (password: string) => Promise<void>;
}

function authErrorMessage(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
  switch (code) {
    case 'auth/invalid-email':
      return 'Проверьте адрес электронной почты.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Неверная почта или пароль.';
    case 'auth/email-already-in-use':
      return 'Этот адрес уже используется. Войдите в существующий аккаунт или привяжите пароль в его настройках.';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'Пароль не соответствует требованиям безопасности Firebase.';
    case 'auth/operation-not-allowed':
      return 'Вход по почте пока не включён в Firebase Authentication.';
    case 'auth/too-many-requests':
      return 'Слишком много попыток. Попробуйте позже.';
    case 'auth/requires-recent-login':
      return 'Для привязки пароля нужно недавно войти в аккаунт. Выйдите и войдите через Google снова.';
    case 'auth/provider-already-linked':
      return 'Пароль уже привязан к этому аккаунту.';
    case 'auth/credential-already-in-use':
      return 'Этот способ входа уже используется другим аккаунтом.';
    case 'auth/network-request-failed':
      return 'Не удалось связаться с Firebase. Проверьте подключение.';
    default:
      return error instanceof Error && !('code' in error)
        ? error.message
        : 'Не удалось выполнить операцию. Попробуйте ещё раз.';
  }
}

export function AuthDialog({
  user,
  onClose,
  onGoogle,
  onEmailSignIn,
  onEmailRegister,
  onPasswordReset,
  onResendVerification,
  onCheckVerification,
  onLinkPassword,
}: AuthDialogProps) {
  const [mode, setMode] = useState<FormMode>(user ? 'link' : 'login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, pending]);

  const chooseMode = (next: FormMode) => {
    setMode(next);
    setPassword('');
    setConfirmPassword('');
    setMessage('');
    setError('');
  };

  const execute = async (action: () => Promise<void>) => {
    if (pending) return;
    setPending(true);
    setError('');
    setMessage('');
    try {
      await action();
    } catch (reason) {
      console.error('Authentication action failed:', reason);
      setError(authErrorMessage(reason));
    } finally {
      setPending(false);
    }
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void execute(async () => {
      if (mode === 'reset') {
        await onPasswordReset(email);
        setMessage('Если аккаунт существует, письмо для восстановления пароля отправлено.');
        return;
      }
      if ((user || mode === 'register') && password.length < 8) {
        setError('Используйте пароль не короче 8 символов.');
        return;
      }
      if ((mode === 'register' || !!user) && password !== confirmPassword) {
        setError('Пароли не совпадают.');
        return;
      }
      if (user) {
        await onLinkPassword(password);
        setPassword('');
        setConfirmPassword('');
        setMessage('Пароль привязан. Теперь можно входить через Google или почту.');
        return;
      }
      if (mode === 'register') {
        await onEmailRegister(email, password);
        setPassword('');
        setConfirmPassword('');
        setMessage('Мы отправили письмо для подтверждения адреса. Откройте ссылку из письма.');
        return;
      }
      const verified = await onEmailSignIn(email, password);
      setPassword('');
      if (!verified) setMessage('Пожалуйста, подтвердите адрес почты, прежде чем сохранять ленты.');
    });
  };

  const isUnverified = !!user && !user.emailVerified;
  const hasPassword = !!user?.providerData.some((provider) => provider.providerId === 'password');
  const showForm = !user || (!!user.emailVerified && !hasPassword && !!user.email);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Вход в TimeLoom"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => { if (!pending) onClose(); }}
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-6 text-neutral-900 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-blue-600">TimeLoom</p>
            <h2 className="mt-1 text-xl font-bold text-neutral-950">
              {isUnverified
                ? 'Подтвердите адрес почты'
                : user
                  ? 'Способы входа'
                  : mode === 'register'
                    ? 'Создать аккаунт'
                    : mode === 'reset'
                      ? 'Восстановить пароль'
                      : 'Войти в аккаунт'}
            </h2>
          </div>
          <button type="button" onClick={onClose} disabled={pending}
            className="rounded-lg p-2 text-neutral-500 hover:bg-neutral-100 disabled:opacity-50"
            aria-label="Закрыть окно авторизации">
            <X className="h-5 w-5" />
          </button>
        </div>

        {isUnverified && (
          <div className="mt-5 space-y-3">
            <p className="text-sm leading-relaxed text-neutral-700">
              Проверьте почту <strong>{user?.email}</strong> и перейдите по ссылке подтверждения.
              Только после подтверждения Firebase разрешит сохранять проекты.
            </p>
            <button type="button" disabled={pending}
              onClick={() => void execute(async () => {
                if (!(await onCheckVerification())) setMessage('Адрес ещё не подтверждён. Проверьте письмо и попробуйте снова.');
              })}
              className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
              Я подтвердил почту
            </button>
            <button type="button" disabled={pending}
              onClick={() => void execute(async () => {
                await onResendVerification();
                setMessage('Новое письмо отправлено. Проверьте также папку «Спам».');
              })}
              className="w-full rounded-lg border border-neutral-300 px-4 py-2 text-sm font-semibold hover:bg-neutral-50 disabled:opacity-50">
              Отправить письмо повторно
            </button>
          </div>
        )}

        {showForm && (
          <form onSubmit={submit} className="mt-5 space-y-3">
            {!user && (
              <label className="block text-xs font-semibold text-neutral-700">
                Электронная почта
                <input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)}
                  maxLength={180} placeholder="name@example.com"
                  className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm text-neutral-900 focus:border-blue-500 focus:outline-none" />
              </label>
            )}

            {user && (
              <p className="text-sm text-neutral-600">
                Привяжите пароль к адресу <strong>{user.email}</strong>, чтобы сохранить доступ к уже созданным лентам через тот же аккаунт.
              </p>
            )}

            {mode !== 'reset' && (
              <label className="block text-xs font-semibold text-neutral-700">
                {user ? 'Новый пароль' : 'Пароль'}
                <input type="password" required minLength={!user && mode === 'login' ? 1 : 8} autoComplete={!user && mode === 'login' ? 'current-password' : 'new-password'}
                  value={password} onChange={(event) => setPassword(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm text-neutral-900 focus:border-blue-500 focus:outline-none" />
              </label>
            )}

            {(mode === 'register' || !!user) && (
              <label className="block text-xs font-semibold text-neutral-700">
                Повторите пароль
                <input type="password" required minLength={8} autoComplete="new-password"
                  value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm text-neutral-900 focus:border-blue-500 focus:outline-none" />
              </label>
            )}

            <button type="submit" disabled={pending}
              className="w-full rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
              {pending ? 'Выполняется…' : user ? 'Привязать пароль' : mode === 'register' ? 'Зарегистрироваться' : mode === 'reset' ? 'Отправить письмо' : 'Войти'}
            </button>
          </form>
        )}

        {user?.emailVerified && hasPassword && (
          <p className="mt-5 text-sm text-neutral-600">Вход по почте и паролю уже доступен для этого аккаунта.</p>
        )}

        {!user && (
          <div className="mt-4 space-y-3 text-center">
            <div className="flex flex-wrap justify-center gap-3 text-xs">
              {mode !== 'login' && (
                <button type="button" onClick={() => chooseMode('login')}
                  className="font-semibold text-blue-700 hover:underline">Уже есть аккаунт? Войти</button>
              )}
              {mode !== 'register' && (
                <button type="button" onClick={() => chooseMode('register')}
                  className="font-semibold text-blue-700 hover:underline">Регистрация</button>
              )}
              {mode !== 'reset' && (
                <button type="button" onClick={() => chooseMode('reset')}
                  className="font-semibold text-blue-700 hover:underline">Забыли пароль?</button>
              )}
            </div>
            <div className="text-xs text-neutral-400">или</div>
            <button type="button" disabled={pending}
              onClick={() => void execute(onGoogle)}
              className="w-full rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-50">
              Войти через Google
            </button>
          </div>
        )}

        {message && <p role="status" className="mt-4 rounded-lg bg-blue-50 p-3 text-xs leading-relaxed text-blue-800">{message}</p>}
        {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-xs leading-relaxed text-rose-700">{error}</p>}
      </div>
    </div>
  );
}
