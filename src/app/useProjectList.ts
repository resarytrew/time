import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TimelineData } from '../types/timeline';
import { projectList } from '../application/timeline/navigation';
import { loadLocalTimelines, loadCloud } from '../services/timelineService';
import type { WorkspaceContext } from './workspaceTypes';

export function useProjectList(
  { user, showToast }: Pick<WorkspaceContext, 'user' | 'showToast'>,
  ready: boolean,
  authVersion: number,
) {
  const [userTimelines, setList] = useState(() => projectList(loadLocalTimelines()));
  const [warning, setWarning] = useState('');
  const generation = useRef(0);
  const uid = user?.emailVerified ? user.uid : undefined;
  const active = useRef(uid);
  const invalidate = useCallback(() => {
    generation.current++;
  }, []);
  useLayoutEffect(() => {
    active.current = uid;
    return invalidate;
  }, [uid, invalidate]);
  const refreshProjects = useCallback(async () => {
    if (active.current !== uid) return;
    const request = ++generation.current;
    try {
      const cloud = uid ? await loadCloud() : null;
      if (generation.current !== request) return;
      const { projects, skipped } =
        cloud && uid ? await cloud.listUserProjects(uid) : { projects: [], skipped: 0 };
      if (generation.current !== request) return;
      setList(projectList(loadLocalTimelines(), projects));
      setWarning(skipped ? 'Не удалось прочитать ленты (' + skipped + '). Другие проекты доступны.' : '');
    } catch {
      if (generation.current === request) setWarning('Не удалось обновить список. Проверьте соединение.');
    }
  }, [uid]);

  useEffect(() => {
    if (!ready) return;
    setList(projectList(loadLocalTimelines()));
    setWarning('');
    if (user?.emailVerified) {
      void loadCloud()
        .then(({ syncUserProfile }) => syncUserProfile(user))
        .catch(() => showToast('Не удалось обновить профиль.'));
    }
    void refreshProjects();
    return invalidate;
  }, [ready, user, authVersion, refreshProjects, showToast, invalidate]);
  function updateSummary(saved: TimelineData) {
    if (active.current !== uid) return;
    setList((rows) =>
      rows.map((row) => (row.id === saved.id && !row.deleting ? { ...saved, stories: [] } : row)),
    );
  }
  return { userTimelines, refreshProjects, warning, updateSummary };
}
