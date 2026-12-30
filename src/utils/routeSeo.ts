export type AppRoute = 'editor' | 'store';

export interface RouteSeoMeta {
  title: string;
  description: string;
  canonical: string;
  robots: string;
  ogType: string;
}

export const SITE_ORIGIN = 'https://velocepdf.ai.studio';

export const ROUTE_SEO: Record<AppRoute, RouteSeoMeta> = {
  editor: {
    title: 'PDF Editor Veloce | Modifica, firma e crea PDF online',
    description:
      'PDF Editor Veloce è un editor PDF online per aprire, modificare, firmare e creare documenti. Aggiungi testo, immagini, forme e annotazioni direttamente dal browser.',
    canonical: `${SITE_ORIGIN}/`,
    robots: 'index, follow',
    ogType: 'website',
  },
  store: {
    title: 'Store Premium | PDF Editor Veloce',
    description:
      'Anteprima dei piani Premium di PDF Editor Veloce: Ultra Light, Bright e Luminous, pass di 30 giorni, acquisti permanenti e integrazioni gratuite con Google Drive, OneDrive e Dropbox.',
    canonical: `${SITE_ORIGIN}/store`,
    robots: 'noindex, nofollow',
    ogType: 'website',
  },
};

export function parsePathname(pathname: string): AppRoute {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/store') {
    return 'store';
  }
  return 'editor';
}

export function getRoutePath(route: AppRoute): string {
  return route === 'store' ? '/store' : '/';
}

export function applyClientRouteSeo(route: AppRoute): void {
  if (typeof document === 'undefined') return;
  const meta = ROUTE_SEO[route];
  document.title = meta.title;

  const setMeta = (selector: string, attr: 'name' | 'property', key: string, content: string) => {
    let el = document.head.querySelector<HTMLMetaElement>(selector);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
  };

  setMeta('meta[name="description"]', 'name', 'description', meta.description);
  setMeta('meta[name="robots"]', 'name', 'robots', meta.robots);
  setMeta('meta[property="og:title"]', 'property', 'og:title', meta.title);
  setMeta('meta[property="og:description"]', 'property', 'og:description', meta.description);
  setMeta('meta[property="og:url"]', 'property', 'og:url', meta.canonical);
  setMeta('meta[name="twitter:title"]', 'name', 'twitter:title', meta.title);
  setMeta('meta[name="twitter:description"]', 'name', 'twitter:description', meta.description);

  let canonicalEl = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', meta.canonical);
}
