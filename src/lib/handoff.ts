/**
 * Landing → app hand-off. The landing page slides its loader up over itself before opening the app
 * (a full page load: the two have separate root layouts, and in production separate origins, so no
 * shared storage). What the app needs travels in the URL's fragment, which survives redirects and is
 * never sent to a server.
 */
const COVER = "cover";
const DRAFT = "draft";
const DRAFT_KEY = "berthwise:draft";

/** How full the emblem is when the landing page hands over; the app fills the rest. */
export const HANDOFF_FILL = 0.5;

/** `cover`: the app's first paint starts under the loader. `draft`: a question typed on the landing page. */
export function appLink(href: string, { cover = false, draft = "" }: { cover?: boolean; draft?: string }): string {
  const params = new URLSearchParams();
  if (cover) params.set(COVER, "1");
  if (draft.trim()) params.set(DRAFT, draft.trim().slice(0, 4000));
  return params.size ? `${href}#${params}` : href;
}

/** Runs in the app before first paint and before analytics: takes the fragment out of the address. */
export const HANDOFF_SCRIPT = `try{var p=new URLSearchParams(location.hash.slice(1)),c=p.has('${COVER}'),d=p.get('${DRAFT}');if(c||d)history.replaceState(null,'',location.pathname+location.search);if(c)document.documentElement.classList.add('is-handoff');if(d)localStorage.setItem('${DRAFT_KEY}',d)}catch(e){}`;

/**
 * Returns the waiting question once, then forgets it. It waits in localStorage because signing up
 * continues in the tab the confirmation email opens.
 */
export function takeDraft(): string {
  try {
    const text = localStorage.getItem(DRAFT_KEY) ?? "";
    localStorage.removeItem(DRAFT_KEY);
    return text;
  } catch { return ""; }
}
