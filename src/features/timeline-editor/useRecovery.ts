import { draftBackup } from '../../application/timeline/draftBackup';
import { useLayoutEffect, useState } from 'react';
import type { useDraft } from './useDraft';
import { copyKeys, pageId, readCopy, writeCopy } from '../../infrastructure/storage/draftCopies';

function findDraft(store: Storage, prefix: string, key: string, id: string, show: (message: string) => void) {
  const keys = copyKeys(store, prefix).sort((a, b) => Number(b === key) - Number(a === key));
  for (const source of keys) {
    const raw = store.getItem(source);
    if (!raw) continue;
    let copy;
    try {
      copy = readCopy(raw, id);
    } catch {
      // Preserve the damaged bytes while keeping the tab's normal reload key.
      if (source === key) {
        try {
          store.setItem('timeloom:unreadable:' + source + ':' + crypto.randomUUID(), raw);
          store.removeItem(source);
        } catch {
          key += ':' + crypto.randomUUID();
        }
      }
      show('Не удалось прочитать черновик. Исходная копия сохранена.');
      continue;
    }
    if (source !== key) {
      const when = copy.savedAt ? new Date(copy.savedAt).toLocaleString('ru-RU') : 'предыдущий сеанс';
      const question = `Найден черновик «${copy.current.title}» (${when}). Восстановить его в этой вкладке? Отмена оставит копию без изменений.`;
      if (!window.confirm(question)) continue;
    }
    return { key, copy, legacy: source === prefix ? raw : undefined };
  }
  return { key };
}

export function useRecovery(
  draft: ReturnType<typeof useDraft>,
  uid: string | undefined,
  canEdit: boolean,
  show: (msg: string) => void,
) {
  const [page] = useState(pageId);
  const {
    snapshot,
    subscribe,
    recover,
    session,
    savedTimeline: { id },
  } = draft;
  const account = draft.serverRevision === null ? 'local' : uid;
  useLayoutEffect(() => {
    if (!account || !canEdit || snapshot().session !== session) return;
    const prefix = 'timeloom:draft:' + account + ':' + id;
    let key = prefix + ':' + page;
    const backup = draftBackup(
      (state) => writeCopy(localStorage, key, state),
      () => show('Не удалось сохранить черновик. Экспортируйте ленту перед выходом.'),
    );
    const { flush } = backup;
    function changed() {
      const state = snapshot();
      if (state.session !== session) return;
      if (state.savedTimeline.id !== id) {
        // A successful cloud promotion moved the draft to another key.
        backup.cancel();
        try {
          localStorage.removeItem(key);
        } catch {
          show('Не удалось убрать прежний черновик');
        }
        return;
      }
      backup.schedule(state);
    }
    try {
      if (snapshot().isDirty) changed();
      else {
        const found = findDraft(localStorage, prefix, key, id, show);
        key = found.key;
        if (found.copy) {
          const { copy, legacy } = found;
          recover(copy.savedTimeline, copy.current, copy.conflicts);
          if (snapshot().isDirty) show('Восстановлен локальный черновик. Проверьте изменения.');
          changed();
          const persisted = flush();
          if (legacy && persisted && localStorage.getItem(prefix) === legacy) localStorage.removeItem(prefix);
        }
      }
    } catch {
      show('Хранилище черновиков недоступно. Скачайте копию ленты перед выходом.');
    }
    const unsubscribe = subscribe(changed);
    const onHidden = () => {
      if (document.hidden) flush();
    };
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    return () => {
      unsubscribe();
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
      flush();
    };
  }, [account, id, session, page, canEdit, show, subscribe, snapshot, recover]);
}
