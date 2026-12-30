import { useEffect, useMemo, useRef, useState } from 'react';

const TAGLINE_LINES = [
  'Understand Your Health.',
  'In Your Language.',
];

export function WordRevealTagline() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const words = useMemo(
    () =>
      TAGLINE_LINES.flatMap((line, lineIdx) =>
        line.split(' ').map((word, wordIdx) => ({
          word,
          lineIdx,
          key: `${lineIdx}-${wordIdx}`,
        }))
      ),
    []
  );

  const [revealedCount, setRevealedCount] = useState<number>(() => {
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return words.length;
    }
    return 0;
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (
      window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
      typeof IntersectionObserver === 'undefined'
    ) {
      setRevealedCount(words.length);
      return;
    }

    let rafId = 0;

    const updateProgress = () => {
      rafId = 0;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const start = vh * 0.85;
      const end = vh * 0.25;
      const raw = (start - rect.top) / Math.max(1, start - end);
      const clamped = Math.max(0, Math.min(1, raw));
      const count = Math.round(clamped * words.length);
      setRevealedCount((prev) => Math.max(prev, count));
    };

    const scheduleUpdate = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateProgress);
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          scheduleUpdate();
        }
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    scheduleUpdate();

    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', scheduleUpdate);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [words.length]);

  let globalIndex = 0;

  return (
    <section className="ml-surface-cream py-20 sm:py-24 border-y border-[#E7E3D5]">
      <div ref={containerRef} className="mx-auto max-w-5xl px-4 sm:px-6">
        <p className="caption-3 uppercase tracking-widest text-[#B9941B] mb-4">
          Core Product Promise
        </p>
        <h2 className="heading-2 max-w-[680px] leading-tight text-[#12233F]">
          <span className="sr-only">Understand Your Health. In Your Language.</span>
          <span aria-hidden="true">
            {TAGLINE_LINES.map((line, lineIdx) => {
              const lineWords = line.split(' ');
              return (
                <span key={lineIdx} className="block">
                  {lineWords.map((word) => {
                    const currentIdx = globalIndex++;
                    const isActive = currentIdx < revealedCount;
                    return (
                      <span
                        key={`${lineIdx}-${currentIdx}`}
                        style={{
                          opacity: isActive ? 1 : 0.28,
                          transform: isActive ? 'translateY(0)' : 'translateY(4px)',
                        }}
                        className="inline-block mr-3 transition-all duration-500 ease-medilens"
                      >
                        {word}
                      </span>
                    );
                  })}
                </span>
              );
            })}
          </span>
        </h2>
        <p className="body-3 text-[#5E6C80] max-w-[680px] mt-6">
          Medical measurements, written scan impressions, and prescription notes become easier to
          review calmly with family members and prepare thoughtful questions for your clinician.
        </p>
      </div>
    </section>
  );
}
