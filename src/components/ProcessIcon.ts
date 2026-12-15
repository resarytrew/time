import { createLucideIcon } from 'lucide-react';

export const ProcessIcon = createLucideIcon('Process', [
  ['circle', { cx: '4.5', cy: '12', r: '3.25', key: 'start' }],
  ['path', { d: 'M8 12H16', key: 'span' }],
  ['circle', { cx: '19.5', cy: '12', r: '3.25', key: 'end' }],
]);
