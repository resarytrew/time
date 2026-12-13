export interface EditHistory<T> {
  past: T[];
  current: T;
  future: T[];
}

export type EditAction<T> =
  | { type: 'reset'; value: T }
  | { type: 'edit' | 'view'; update: (value: T) => T }
  | { type: 'undo' | 'redo' };

export function editHistory<T>(state: EditHistory<T>, action: EditAction<T>): EditHistory<T> {
  switch (action.type) {
    case 'reset': return { past: [], current: action.value, future: [] };
    case 'edit': {
      const current = action.update(state.current);
      if (current === state.current) return state;
      return { past: [...state.past.slice(-49), state.current], current, future: [] };
    }
    case 'view': return {
      past: state.past.map(action.update), current: action.update(state.current), future: state.future.map(action.update),
    };
    case 'undo': return state.past.length ? {
      past: state.past.slice(0, -1), current: state.past[state.past.length - 1], future: [state.current, ...state.future],
    } : state;
    case 'redo': return state.future.length ? {
      past: [...state.past, state.current], current: state.future[0], future: state.future.slice(1),
    } : state;
  }
}
