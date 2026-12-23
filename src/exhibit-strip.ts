/**
 * The exhibit strip in index.html is a jump menu: one in-page link per exhibit,
 * then the Challenge. This marks the link of the part being read with
 * aria-current="true": the last one whose top has reached the place where a
 * strip link lands it, just under the sticky top bar (html's scroll-padding-top
 * plus the target's scroll-margin-top in style.css).
 */
export function mountExhibitStrip(root: ParentNode = document): void {
  const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('.exhibit-strip a.exhibit-strip-item[href^="#"]'));
  if (links.length === 0) return;

  const update = (): void => {
    const padding = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    let current: HTMLAnchorElement | null = null;
    for (const link of links) {
      const target = document.getElementById(link.hash.slice(1));
      if (!target) continue;
      const landing = padding + (parseFloat(getComputedStyle(target).scrollMarginTop) || 0);
      // A few pixels of slack, so a target that a jump has just landed counts as reached.
      if (target.getBoundingClientRect().top <= landing + 8) current = link;
    }
    for (const link of links) {
      if (link === current) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }
  };

  // Browsers fire scroll at most once per frame, so update needs no throttle.
  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  addEventListener('hashchange', update);
  update();
}
