// Light navbar text while the dark hero is behind it
(() => {
    const nav = document.querySelector(".nav"), track = document.querySelector(".track")
    const watch = () => nav.classList.toggle("on-stage", track.getBoundingClientRect().bottom > 70)
    addEventListener("scroll", watch, { passive: true }); addEventListener("resize", watch); watch()
})();

// The film plays while the hero is on screen. The button stops it for good; with reduced motion it starts stopped.
(() => {
    const film = document.querySelector(".film"), button = document.querySelector(".film-toggle")
    let wanted = !matchMedia("(prefers-reduced-motion: reduce)").matches, visible = false
    const apply = () => {
        if (wanted && visible) film.play().catch(() => {}); else film.pause()
        button.classList.toggle("is-paused", !wanted)
        button.setAttribute("aria-label", wanted ? "Zastavit video" : "Přehrát video")
    }
    button.hidden = false
    button.addEventListener("click", () => { wanted = !wanted; apply() })
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; apply() }).observe(film)
})();
