import type { User } from 'firebase/auth';
import type { useDraft } from '../features/timeline-editor/useDraft';
import type { getAccess } from '../features/timeline-sharing/access';
import type { useWorkspaceUI } from './useWorkspaceUI';

export type WorkspaceContext = {
  user: User | null;
  draft: ReturnType<typeof useDraft>;
  ui: ReturnType<typeof useWorkspaceUI>;
  access: ReturnType<typeof getAccess>;
  showToast: (message: string) => void;
  reportError: (error: unknown, fallback: string) => void;
};
