import { useEffect, useMemo, useState } from "react";
import { browserStorage } from "../core/storage";
import { Workspace } from "../core/workspace";

let singleton: Workspace | null = null;

export function getWorkspace(): Workspace {
  if (!singleton) singleton = new Workspace(browserStorage());
  return singleton;
}

export function useWorkspace(): { ws: Workspace; version: number } {
  const ws = useMemo(getWorkspace, []);
  const [version, setVersion] = useState(0);
  useEffect(() => ws.subscribe(() => setVersion((v) => v + 1)), [ws]);
  return { ws, version };
}
