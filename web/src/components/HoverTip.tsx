import { useState, type ReactNode } from "react";

interface Props {
  title: string;
  description: string;
  children: ReactNode;
  side?: "right" | "top" | "bottom";
}

export function HoverTip({ title, description, children, side = "right" }: Props) {
  const [show, setShow] = useState(false);

  return (
    <div
      className="hover-tip-wrap"
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
      onFocus={() => setShow(true)}
      onBlur={() => setShow(false)}
    >
      {children}
      {show && (
        <div className={"hover-tip hover-tip-" + side} role="tooltip">
          <div className="hover-tip-title">{title}</div>
          <div className="hover-tip-desc">{description}</div>
        </div>
      )}
    </div>
  );
}
