import type { ReactNode } from "react";
import { Icon, type AppIconName } from "./icons.tsx";

interface Props {
  icon?: AppIconName;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  children?: ReactNode;
}

/** Consistent empty-state treatment for any view/page with nothing to show yet. */
export function EmptyState({ icon = "empty", title, description, action, children }: Props) {
  return (
    <div
      style={{ height: "100%", width: "100%", display: "grid", placeItems: "center", padding: 24 }}
    >
      <div style={{ textAlign: "center", maxWidth: 340 }}>
        <div style={{ color: "var(--color-primary)", opacity: 0.7, marginBottom: 10 }}>
          <Icon name={icon} size={40} strokeWidth={1.4} />
        </div>
        <div style={{ fontWeight: 700, fontSize: 16 }}>{title}</div>
        {description && (
          <div style={{ color: "var(--color-muted)", fontSize: 13.5, marginTop: 6 }}>
            {description}
          </div>
        )}
        {action && (
          <button className="btn btn-primary" style={{ marginTop: 14 }} onClick={action.onClick}>
            {action.label}
          </button>
        )}
        {children}
      </div>
    </div>
  );
}
