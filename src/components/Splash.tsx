import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { OsmoMark } from './OsmoLogo';
import { loadCustomizationSettings } from '../lib/customization';

const SEEN_KEY = 'osmo_splash_seen_v1';

/**
 * Opening animation — the idea behind the name: letters from every course drift in and
 * soak into the Zekimo ring (osmosis), the ring swells a little with each one, then the
 * wordmark appears and the whole thing fades into the app. Once per visit, tap to skip,
 * and never shown when animations are off.
 */
const DROPS = [
  { glyph: 'ñ', bg: '#FFC86B', ink: '#7A3A12', angle: 200 },
  { glyph: '語', bg: '#FF9AA2', ink: '#7A1626', angle: 145 },
  { glyph: 'é', bg: '#8FC5FF', ink: '#0E3A73', angle: 95 },
  { glyph: 'Aa', bg: '#A8E37E', ink: '#24520E', angle: 30 },
  { glyph: '字', bg: '#C9B6FF', ink: '#33186E', angle: -30 },
  { glyph: '部', bg: '#86E3D2', ink: '#0B4A42', angle: -95 },
  { glyph: 'ü', bg: '#FFD6A0', ink: '#6B3A0B', angle: -150 },
];
const RADIUS = 210;
const ABSORB_START = 0.25;
const STAGGER = 0.09;
const TRAVEL = 0.55;
const ALL_IN = ABSORB_START + STAGGER * (DROPS.length - 1) + TRAVEL; // ≈ 1.34s
const HOLD_MS = (ALL_IN + 0.6) * 1000;

function shouldShow(): boolean {
  try {
    if (sessionStorage.getItem(SEEN_KEY)) return false;
  } catch {
    // storage blocked: still fine to show once
  }
  if (!loadCustomizationSettings().animationsEnabled) return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  return true;
}

export function Splash() {
  const [visible, setVisible] = useState(shouldShow);

  useEffect(() => {
    if (!visible) return;
    try {
      sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      // ignore
    }
    const id = window.setTimeout(() => setVisible(false), HOLD_MS);
    return () => window.clearTimeout(id);
  }, [visible]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key="splash"
          className="osmo-splash fixed inset-0 z-[200] flex cursor-pointer items-center justify-center"
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.35, ease: 'easeOut' } }}
          onClick={() => setVisible(false)}
          role="presentation"
        >
          <div className="relative flex flex-col items-center">
            <div className="relative h-28 w-28">
              {DROPS.map((d, i) => {
                const rad = (d.angle * Math.PI) / 180;
                const x = Math.cos(rad) * RADIUS;
                const y = -Math.sin(rad) * RADIUS;
                const delay = ABSORB_START + i * STAGGER;
                return (
                  <motion.span
                    key={d.glyph}
                    className="absolute left-1/2 top-1/2 flex h-14 w-14 items-center justify-center rounded-2xl text-2xl font-black shadow-lg"
                    style={{ backgroundColor: d.bg, color: d.ink, marginLeft: -28, marginTop: -28, fontFamily: "'Nunito', 'Noto Sans JP', sans-serif" }}
                    initial={{ x, y, scale: 0.6, opacity: 0 }}
                    animate={{
                      x: [x, x * 0.92, 0],
                      y: [y, y * 0.92, 0],
                      scale: [0.6, 1, 0.15],
                      opacity: [0, 1, 0],
                    }}
                    transition={{ duration: TRAVEL + 0.25, delay: delay - 0.25, times: [0, 0.3, 1], ease: 'easeIn' }}
                  >
                    {d.glyph}
                  </motion.span>
                );
              })}
              {/* the ring swells a little as each letter soaks in */}
              <motion.div
                className="osmo-splash-mark absolute inset-0"
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{
                  scale: [0.5, 1, ...DROPS.flatMap(() => [1.07, 1]), 1],
                  opacity: [0, 1, ...DROPS.flatMap(() => [1, 1]), 1],
                }}
                transition={{ duration: ALL_IN + 0.15, ease: 'easeOut' }}
              >
                <OsmoMark className="h-full w-full" />
              </motion.div>
            </div>
            <motion.div
              className="osmo-wordmark mt-5 text-5xl leading-none"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: ALL_IN - 0.1, duration: 0.4, ease: 'easeOut' }}
            >
              osmo
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
