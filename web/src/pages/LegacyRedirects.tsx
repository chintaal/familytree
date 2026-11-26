import { Navigate, useParams } from "react-router-dom";
import { focusInView } from "../lib/links.ts";

/** Old standalone /tree/:pid and /pedigree/:pid pages were folded into the
 * unified StudioHub canvas. Keep the URLs working for existing bookmarks/links. */
export function LegacyTreeRedirect() {
  const { pid = "" } = useParams();
  return <Navigate to={focusInView(pid, "tree")} replace />;
}

export function LegacyPedigreeRedirect() {
  const { pid = "" } = useParams();
  return <Navigate to={focusInView(pid, "pedigree")} replace />;
}
