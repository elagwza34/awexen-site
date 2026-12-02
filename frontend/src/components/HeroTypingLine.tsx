import { useLayoutEffect, useState } from "react";

const LETTER_MS = 40;
const letters = (text: string) => text.match(/\P{M}\p{M}*|\p{M}+/gu) ?? [];

export function heroTypingDuration(text: string) {
  return letters(text).length * LETTER_MS;
}

export default function HeroTypingLine({
  text, delay = 0, disabled, className,
}: {
  text: string;
  delay?: number;
  disabled: boolean;
  className?: string;
}) {
  const [typed, setTyped] = useState<string | null>(null);

  useLayoutEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const characters = letters(text);
    let timer: number;
    let count = 0;

    function typeNext() {
      count += 1;
      if (count >= characters.length) {
        setTyped(null);
        return;
      }
      setTyped(characters.slice(0, count).join(""));
      timer = window.setTimeout(typeNext, LETTER_MS);
    }

    function start() {
      window.clearTimeout(timer);
      count = 0;
      if (disabled || motion.matches || characters.length < 2) {
        setTyped(null);
        return;
      }
      setTyped("");
      timer = window.setTimeout(typeNext, delay);
    }

    start();
    motion.addEventListener("change", start);
    return () => {
      window.clearTimeout(timer);
      motion.removeEventListener("change", start);
    };
  }, [text, delay, disabled]);

  return (
    <span className="relative block">
      <span className={typed === null ? className : `opacity-0 motion-reduce:opacity-100 ${className ?? ""}`}>{text}</span>
      {typed !== null && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-0 motion-reduce:hidden">
          <span className={className}>{typed}</span>
          {typed && <span className="ms-0.5 inline-block h-[.75em] w-[2px] bg-brand-400 align-baseline" />}
        </span>
      )}
    </span>
  );
}
