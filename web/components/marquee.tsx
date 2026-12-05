"use client";

import { useLayoutEffect, useRef, useState } from "react";

/**
 * Một dòng chữ. Nếu dài hơn ô chứa thì chạy qua lại để đọc được hết, thay vì cắt bằng "…".
 * Vừa ô thì đứng yên như text thường.
 */
export function Marquee({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [overflow, setOverflow] = useState(0);

  useLayoutEffect(() => {
    const box = boxRef.current;
    const inner = textRef.current;
    if (!box || !inner) return;
    const measure = () =>
      setOverflow(Math.max(0, Math.ceil(inner.scrollWidth - box.clientWidth)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(inner);
    return () => observer.disconnect();
  }, [text]);

  const moving = overflow > 0;
  return (
    <span
      ref={boxRef}
      className={`block overflow-hidden whitespace-nowrap ${className}`}
      title={moving ? text : undefined}
    >
      <span
        ref={textRef}
        className={moving ? "marquee-track" : "inline-block"}
        style={
          moving
            ? ({
                "--marquee-shift": `-${overflow}px`,
                // ~40px/giây, cộng thời gian dừng ở 2 đầu
                "--marquee-duration": `${Math.max(3, overflow / 40 + 2)}s`,
              } as React.CSSProperties)
            : undefined
        }
      >
        {text}
      </span>
    </span>
  );
}
