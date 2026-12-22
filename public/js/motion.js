function startAnimations() {
  const media = gsap.matchMedia();
  media.add('(prefers-reduced-motion: no-preference)', context => {
    const hero = document.querySelector('.portrait');
    if (hero && !location.hash && !document.querySelector('.intro-ready .site-intro')) {
      gsap.from(hero, {
        y: 16,
        rotation: -3,
        scale: 0.96,
        duration: 0.65,
        ease: 'back.out(1.6)',
        clearProps: 'transform',
      });
    }

    context.add('reveal', element => {
      const cards = element.querySelectorAll('.project-card');
      gsap.from(cards.length ? cards : element, {
        y: 12,
        opacity: 0.6,
        duration: 0.38,
        stagger: 0.05,
        ease: 'power2.out',
        clearProps: 'transform,opacity',
      });
    });

    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        if (!entry.target.matches(':focus-within, :target')) context.reveal(entry.target);
      }
    });

    for (const element of document.querySelectorAll('.profile > h2, .projects')) {
      observer.observe(element);
    }
    return () => observer.disconnect();
  });
}

if ('IntersectionObserver' in window) {
  const preference = matchMedia('(prefers-reduced-motion: no-preference)');
  function loadAnimations() {
    if (!preference.matches) return;
    preference.removeEventListener('change', loadAnimations);
    const script = document.createElement('script');
    script.src = '/js/gsap.min.js';
    script.onload = startAnimations;
    document.head.appendChild(script);
  }
  preference.addEventListener('change', loadAnimations);
  loadAnimations();
}
