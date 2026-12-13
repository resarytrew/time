import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Произошла непредвиденная ошибка приложения.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#14111b] p-6 text-neutral-100">
          <div className="max-w-md rounded-xl border border-white/10 bg-[#1e1a28] p-6 shadow-2xl">
            <h1 className="text-lg font-bold text-white">Ошибка загрузки интерфейса</h1>
            <p className="mt-2 text-sm text-neutral-300 leading-relaxed">
              Не удалось обработать операцию. Вы можете перезагрузить страницу — несохранённые локальные черновики не повредят вашу коллекцию.
            </p>
            <p className="mt-3 rounded-lg bg-black/30 p-3 font-mono text-xs text-rose-300 break-words">
              {this.state.message.slice(0, 260)}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-400 transition-colors"
            >
              Перезагрузить «Ленту»
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
