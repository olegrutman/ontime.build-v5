// In-memory stand-in for "@/lib/router-compat" in component tests, replacing
// react-router's MemoryRouter. Use with:
//   vi.mock('@/lib/router-compat', () => import('@/test/memoryRouterCompat'));
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

type Loc = { pathname: string; search: string; hash: string };
type Ctx = { loc: Loc; go: (to: string) => void };

function parse(to: string, base: Loc): Loc {
  const [beforeHash = "", hash = ""] = to.split("#");
  const [pathname = "", search = ""] = beforeHash.split("?");
  return {
    pathname: pathname || base.pathname,
    search: search ? `?${search}` : "",
    hash: hash ? `#${hash}` : "",
  };
}

const RouterContext = createContext<Ctx | null>(null);

function useCtx(): Ctx {
  const ctx = useContext(RouterContext);
  if (!ctx) throw new Error("Router hooks need a <MemoryRouter> in this test");
  return ctx;
}

export function MemoryRouter({ children, initialEntries }: { children?: ReactNode; initialEntries?: string[] }) {
  const [loc, setLoc] = useState<Loc>(() =>
    parse(initialEntries?.[0] ?? "/", { pathname: "/", search: "", hash: "" }),
  );
  const go = useCallback((to: string) => setLoc((prev) => parse(to, prev)), []);
  const value = useMemo(() => ({ loc, go }), [loc, go]);
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useLocation() {
  const { loc } = useCtx();
  return { ...loc, state: null as unknown, key: loc.pathname + loc.search };
}

export function useNavigate() {
  const { go } = useCtx();
  return useCallback((to: string | number) => { if (typeof to === "string") go(to); }, [go]);
}

export function useParams<T extends Record<string, string | undefined> = Record<string, string | undefined>>(): T {
  return {} as T;
}

type SearchInit = URLSearchParams | Record<string, string> | ((prev: URLSearchParams) => URLSearchParams);

export function useSearchParams(): [URLSearchParams, (init: SearchInit, opts?: { replace?: boolean }) => void] {
  const { loc, go } = useCtx();
  const params = useMemo(() => new URLSearchParams(loc.search), [loc.search]);
  const setParams = useCallback(
    (init: SearchInit) => {
      const next =
        typeof init === "function" ? init(new URLSearchParams(loc.search))
        : init instanceof URLSearchParams ? init
        : new URLSearchParams(init);
      const text = next.toString();
      go(`${loc.pathname}${text ? `?${text}` : ""}`);
    },
    [go, loc.pathname, loc.search],
  );
  return [params, setParams];
}

export function Link({ to, children, replace: _replace, state: _state, ...rest }: { to: string; children?: ReactNode; replace?: boolean; state?: unknown } & Record<string, unknown>) {
  const { go } = useCtx();
  return (
    <a href={to} onClick={(event) => { event.preventDefault(); go(to); }} {...rest}>
      {children}
    </a>
  );
}

export const NavLink = Link;

export function Navigate({ to }: { to: string; replace?: boolean; state?: unknown }) {
  const { go, loc } = useCtx();
  if (parse(to, loc).pathname !== loc.pathname) queueMicrotask(() => go(to));
  return null;
}

export function Outlet() {
  return null;
}
