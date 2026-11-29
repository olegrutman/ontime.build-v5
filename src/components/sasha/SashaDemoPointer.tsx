import { motion, useReducedMotion } from 'framer-motion';
import { MousePointer2 } from 'lucide-react';
import sashaAvatar from '@/assets/sasha-avatar.png';

interface SashaDemoPointerProps {
  rect: DOMRect;
  playing: boolean;
}

export function SashaDemoPointer({ rect, playing }: SashaDemoPointerProps) {
  const reduceMotion = useReducedMotion();
  const x = Math.min(window.innerWidth - 58, Math.max(8, rect.right - 14));
  const y = Math.min(window.innerHeight - 64, Math.max(8, rect.bottom - 12));

  return (
    <>
      <motion.div
        className="fixed left-0 top-0 z-[82] h-14 w-14"
        initial={false}
        animate={{ x, y }}
        transition={reduceMotion ? { duration: 0 } : { type: 'spring', stiffness: 230, damping: 25, mass: 0.8 }}
        aria-hidden
      >
        <div className="relative h-full w-full drop-shadow-xl">
          <img src={sashaAvatar} alt="" className="absolute bottom-0 right-0 h-10 w-10 rounded-full border-2 border-card object-cover ring-2 ring-primary/50" />
          <MousePointer2 className="absolute left-0 top-0 h-7 w-7 fill-primary text-primary-foreground" strokeWidth={1.8} />
        </div>
      </motion.div>
      {playing && !reduceMotion && (
        <motion.div
          className="fixed rounded-xl border-2 border-primary"
          style={{ left: rect.left - 9, top: rect.top - 9, width: rect.width + 18, height: rect.height + 18 }}
          animate={{ opacity: [0.75, 0.15, 0.75], scale: [1, 1.025, 1] }}
          transition={{ duration: 1.7, repeat: Infinity, ease: 'easeInOut' }}
          aria-hidden
        />
      )}
    </>
  );
}
