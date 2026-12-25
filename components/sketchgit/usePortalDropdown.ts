import React from "react";

/**
 * Manages dropdown open state and positions the menu via `getBoundingClientRect`
 * so it can be rendered in a React portal outside the overflow-clipped `#topbar`.
 */
export function usePortalDropdown(align: "left" | "right" = "left") {
  const [open, setOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  const [menuStyle, setMenuStyle] = React.useState<React.CSSProperties>({});

  React.useEffect(() => {
    if (!open) return;

    // Position the floating menu relative to the trigger button.
    if (triggerRef.current) {
      const r = triggerRef.current.getBoundingClientRect();
      setMenuStyle(
        align === "left"
          ? { top: r.bottom + 6, left: r.left }
          : { top: r.bottom + 6, right: window.innerWidth - r.right }
      );
    }

    function onMouseDown(e: MouseEvent) {
      if (
        !triggerRef.current?.contains(e.target as Node) &&
        !menuRef.current?.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [open, align]);

  return { open, setOpen, triggerRef, menuRef, menuStyle };
}
