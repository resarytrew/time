import { useEffect, useRef, useState } from 'react';
import { LazyMotion, domAnimation, m, useReducedMotion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';

export interface WheelCommand {
  icon: LucideIcon;
  title: string;
  run: () => void;
}

interface Props {
  items: WheelCommand[];
  point?: { x: number; y: number };
  onDismiss: () => void;
}

const spring = { type: 'spring', stiffness: 460, damping: 33, mass: 0.82 } as const;

export function CommandWheel({ items, point, onDismiss }: Props) {
  const reduced = useReducedMotion();
  const menu = useRef<HTMLDivElement>(null);
  const lastStep = useRef(-Infinity);
  const gesture = useRef<{ x: number; angle: number; start: number; moved: boolean } | null>(null);
  const [step, setStep] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  const count = items.length;
  const arc = 360 / count;
  const active = hover !== null && hover < count ? hover : ((step % count) + count) % count;
  const advance = (dir: number) => {
    setHover(null);
    setStep((n) => n + dir);
  };
  const run = (index: number) => {
    onDismiss();
    items[index]?.run();
  };
  useEffect(() => {
    const el = menu.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (!delta || e.timeStamp - lastStep.current < 105) return;
      lastStep.current = e.timeStamp;
      advance(Math.sign(delta));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [count]);
  const angle = (x: number, y: number) => {
    const rect = menu.current!.getBoundingClientRect();
    return (Math.atan2(y - rect.top - rect.height / 2, x - rect.left - rect.width / 2) * 180) / Math.PI;
  };
  const transition = reduced ? { duration: 0 } : spring;
  const command = items[active];
  if (!command) return null;
  return (
    <LazyMotion features={domAnimation}>
      <m.div
        role="menu"
        aria-label="Круговое меню"
        tabIndex={-1}
        ref={menu}
        className={'command-wheel' + (point ? ' by-card' : '')}
        style={
          point && {
            left: 'clamp(112px, ' + point.x + 'px, 100% - 112px)',
            top: 'clamp(112px, ' + point.y + 'px, 100% - 112px)',
          }
        }
        aria-activedescendant={'command-' + active}
        initial={reduced ? false : { opacity: 0, scale: 0.78 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={transition}
        onKeyDown={(e) => {
          if (e.key === 'Tab') {
            onDismiss();
            return;
          }
          if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(e.key)) {
            e.preventDefault();
            advance(['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 1);
          } else if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            run(active);
          }
        }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerLeave={() => setHover(null)}
        onPointerDown={(e) => {
          if (e.button) return;
          e.preventDefault();
          gesture.current = { x: e.clientX, angle: angle(e.clientX, e.clientY), start: step, moved: false };
        }}
        onPointerMove={(e) => {
          const g = gesture.current;
          if (!e.buttons || !g) {
            const target = (e.target as Element).closest<HTMLElement>('[data-command]');
            if (target && e.pointerType === 'mouse') setHover(Number(target.dataset.command));
            return;
          }
          const a = angle(e.clientX, e.clientY);
          const delta = ((a - g.angle + 540) % 360) - 180;
          if (!g.moved && Math.abs(delta) < 10 && Math.abs(g.x - e.clientX) < 9) return;
          g.moved = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          g.angle = a;
          g.start -= delta / arc;
          setHover(null);
          setStep(Math.round(g.start));
        }}
        onPointerCancel={() => {
          gesture.current = null;
        }}
        onClickCapture={(e) => {
          if (gesture.current?.moved) {
            e.preventDefault();
            e.stopPropagation();
          }
          gesture.current = null;
        }}
      >
        {items.map(({ title, icon: Icon }, i) => {
          const rotation = (i - step) * arc;
          return (
            <m.div className="orbit" key={title} animate={{ rotate: rotation }} initial={false} transition={transition}>
              <m.div animate={{ rotate: -rotation }} initial={false} transition={transition}>
                <button
                  id={'command-' + i}
                  role="menuitem"
                  tabIndex={-1}
                  aria-label={title}
                  data-command={i}
                  data-current={i === active}
                  onClick={() => run(i)}
                >
                  <Icon size={19} />
                </button>
              </m.div>
            </m.div>
          );
        })}
        <button
          className="wheel-center"
          tabIndex={-1}
          aria-label={'Выполнить команду «' + command.title + '»'}
          onClick={() => run(active)}
        >
          <span>{command.title}</span>
        </button>
      </m.div>
    </LazyMotion>
  );
}
