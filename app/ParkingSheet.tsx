import { ChevronUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export default function ParkingSheet({
  label,
  title,
  children,
}: {
  label: string;
  title: string;
  children: React.ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const sheet = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  // Keep the map attribution above the visible portion of the sheet.
  useEffect(() => {
    const panel = sheet.current!;
    const main = panel.closest("main")!;
    const observer = new ResizeObserver(() => {
      main.style.setProperty("--sheet", panel.offsetHeight + "px");
    });
    observer.observe(panel);
    return () => {
      observer.disconnect();
      main.style.removeProperty("--sheet");
    };
  }, []);

  return (
    <section
      ref={sheet}
      aria-label={label}
      className={collapsed ? "collapsed" : undefined}
      onTouchStart={(event) => {
        swipe.current = null;
        if (
          event.touches.length !== 1 ||
          !matchMedia("(max-width: 760px)").matches
        ) return;
        // Let the user scroll back through details without minimizing them.
        const body = content.current!;
        if (body.contains(event.target as Node) && body.scrollTop > 0) return;
        const touch = event.touches[0];
        swipe.current = { x: touch.clientX, y: touch.clientY };
      }}
      onTouchCancel={() => { swipe.current = null; }}
      onTouchEnd={(event) => {
        const start = swipe.current;
        swipe.current = null;
        if (!start) return;
        const touch = event.changedTouches[0];
        const dy = touch.clientY - start.y;
        if (
          (collapsed ? -dy : dy) < 40 ||
          Math.abs(dy) <= Math.abs(touch.clientX - start.x)
        ) return;
        if (event.cancelable) event.preventDefault();
        setCollapsed(dy > 0);
      }}
    >
      <button
        className="sheet-handle"
        aria-label={
          collapsed ? "Expand " + title : "Minimize " + label.toLowerCase()
        }
        aria-expanded={!collapsed}
        onClick={() => setCollapsed(!collapsed)}
      >
        {collapsed && (
          <>
            <span>{title}</span>
            <ChevronUp size={18} aria-hidden="true" />
          </>
        )}
      </button>
      <div className="sheet-content" ref={content}>
        {children}
      </div>
    </section>
  );
}
