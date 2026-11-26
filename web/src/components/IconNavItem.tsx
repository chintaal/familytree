import { NavLink } from "react-router-dom";
import { Icon, type AppIconName } from "./icons.tsx";
import { HoverTip } from "./HoverTip.tsx";

interface BaseProps {
  icon: AppIconName;
  label: string;
  description: string;
  active?: boolean;
}

interface LinkProps extends BaseProps {
  to: string;
  end?: boolean;
  onClick?: never;
}

interface ButtonProps extends BaseProps {
  to?: never;
  end?: never;
  onClick: () => void;
}

type Props = LinkProps | ButtonProps;

function ItemBody({ icon, label, active }: { icon: AppIconName; label: string; active?: boolean }) {
  return (
    <>
      <span className={"icon-nav-icon" + (active ? " active" : "")}>
        <Icon name={icon} size={19} />
      </span>
      <span className={"icon-nav-label" + (active ? " active" : "")}>{label}</span>
    </>
  );
}

export function IconNavItem(props: Props) {
  const { icon, label, description, active } = props;

  return (
    <HoverTip title={label} description={description}>
      {"to" in props && props.to ? (
        <NavLink to={props.to} end={props.end} className="icon-nav-item">
          {({ isActive }) => <ItemBody icon={icon} label={label} active={isActive} />}
        </NavLink>
      ) : (
        <button
          type="button"
          className="icon-nav-item"
          onClick={props.onClick}
          aria-pressed={active}
        >
          <ItemBody icon={icon} label={label} active={active} />
        </button>
      )}
    </HoverTip>
  );
}
