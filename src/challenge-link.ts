// The Challenge at the end of the page: its link names, and loading its panel.
//
// The panel and its editor arrive in files of their own, so the first paint stays inside the
// size budget it had before (see scripts/check-budget.mjs). They are fetched when the section
// comes near the screen, or at once for a Challenge link.

const CHALLENGE_LINK = /^#((attack-)?challenge$|student-adversary$|share=)/;

/** #challenge, its two older names in the Crypto Lab catalog, and links that carry a program. */
export const isChallengeLink = (): boolean => CHALLENGE_LINK.test(location.hash);

// The exhibits keep their scenario settings in the address as well (src/ui/scenario.ts), and
// they rewrite it while they start. main.ts imports this file before any exhibit, so a
// Challenge link is set aside here, before the scenario code reads the address, and put back
// once the exhibits are drawn. A #share= link then still holds the program exactly as sent.
const arrivedWith = isChallengeLink() ? location.hash : null;
if (arrivedWith) history.replaceState(null, '', `${location.pathname}${location.search}`);

export function watchChallenge(section: HTMLElement): void {
  if (arrivedWith) history.replaceState(null, '', `${location.pathname}${location.search}${arrivedWith}`);
  const load = (): Promise<void> => import('./student-challenge').then(
    (panel) => panel.openChallenge(section),
    () => {
      // The alert in index.html: shown only when the panel's file cannot be fetched.
      const alert = section.querySelector<HTMLElement>(':scope > [role="alert"]');
      if (alert) alert.hidden = false;
    },
  );
  const follow = (): void => {
    if (isChallengeLink()) void load();
  };
  follow();
  addEventListener('hashchange', follow);
  new IntersectionObserver((entries, observer) => {
    if (!entries.at(-1)?.isIntersecting) return;
    observer.disconnect();
    void load();
  }, { rootMargin: '600px' }).observe(section);
}
