export function createRevealObserver(rootMargin, threshold = 0.08) {
  return new IntersectionObserver((entries, observer) => {
    let index = 0;
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      target.style.setProperty('--reveal-delay', `${Math.min(index++, 3) * 65}ms`);
      target.classList.replace('reveal-pending', 'reveal-visible');
      observer.unobserve(target);
    }
  }, { rootMargin, threshold });
}
