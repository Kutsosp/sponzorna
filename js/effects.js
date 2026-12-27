// Effects on GSAP + ScrollTrigger + Lenis. Every block looks for its own data attribute and does nothing without it.
(() => {
    if (!window.gsap || !window.ScrollTrigger) return
    gsap.registerPlugin(ScrollTrigger)
    const all = (selector, root = document) => [...root.querySelectorAll(selector)]
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const mouse = window.matchMedia("(hover: hover) and (pointer: fine)").matches

    // [data-main-cta]: the navbar button appears once the hero button has scrolled away and the links step aside
    const mainCta = document.querySelector("[data-main-cta]")
    const menuCta = document.querySelector(".menu-cta")
    if (mainCta && menuCta) gsap.matchMedia().add("(min-width: 1024px)", () => {
        const links = all(".menu a:not(.menu-cta)")
        const t = calm ? 0 : 1
        let shown = false
        const place = (show, move) => {
            const room = menuCta.offsetWidth + parseFloat(getComputedStyle(menuCta.parentElement).columnGap || 0)
            links.forEach((link, i) => gsap.to(link, {
                x: show ? -room : 0,
                duration: 0.7 * move,
                delay: 0.06 * move * (show ? i : links.length - 1 - i),
                ease: show ? "back.out(1.5)" : "power3.out",
                overwrite: true, // one tween per link: a stagger can leave links stuck when scrolling fast
            }))
            gsap.to(menuCta, { autoAlpha: show ? 1 : 0, x: show ? 0 : 40, duration: (show ? 0.7 : 0.3) * move, delay: show ? 0.2 * move : 0, ease: show ? "back.out(1.5)" : "power2.in", overwrite: true })
        }
        gsap.set(menuCta, { autoAlpha: 0, x: 40 })
        const watcher = new IntersectionObserver(([entry]) => {
            const show = !entry.isIntersecting && entry.boundingClientRect.top < window.innerHeight / 2
            if (show !== shown) place((shown = show), t)
        }, { rootMargin: "-60px 0px 0px 0px" })
        watcher.observe(mainCta)
        const refit = () => shown && place(true, 0)
        window.addEventListener("resize", refit)
        return () => { watcher.disconnect(); window.removeEventListener("resize", refit); gsap.set([menuCta, ...links], { clearProps: "all" }) }
    })

    if (calm) return

    // ScrollTrigger jumps to the top to measure. CSS smooth scrolling turns that jump into a glide, so after a reload further
    // down, or a zoom, every start point came out wrong. Links glide through Lenis, or on a phone through the handler here.
    document.documentElement.style.scrollBehavior = "auto"
    if (!mouse) document.addEventListener("click", (e) => {
        const link = e.target.closest('a[href^="#"]'), to = link && link.hash && document.getElementById(link.hash.slice(1))
        if (!to || e.defaultPrevented) return
        e.preventDefault()
        history.pushState(null, "", link.hash)
        to.scrollIntoView({ behavior: "smooth" })
    })

    // [data-rise]: hero items fade in one after another. [data-word]: words that follow, softly.
    gsap.from("[data-rise]", { opacity: 0, y: 20, duration: 0.7, ease: "power3.out", stagger: 0.09 })
    gsap.from("[data-word]", { opacity: 0, y: 8, duration: 1, ease: "sine.out", stagger: 0.35, delay: 0.9 })

    // [data-underline]: the line under a word draws itself
    all("[data-underline] path").forEach((path) => {
        const length = path.getBoundingClientRect().width * 1.15
        gsap.fromTo(path, { strokeDasharray: `${length} ${length * 2}`, strokeDashoffset: length * 1.1 }, {
            strokeDashoffset: 0, duration: 0.9, delay: 0.35, ease: "power2.inOut",
            onComplete: () => gsap.set(path, { clearProps: "strokeDasharray,strokeDashoffset" }),
        })
    })

    // [data-blobs] around one or more .blob: the nearest shape leans towards the cursor
    if (mouse) all("[data-blobs]").forEach((area) => {
        const clamp = gsap.utils.clamp(-1, 1)
        const shapes = all(".blob", area).map((el) => {
            const r = getComputedStyle(el).getPropertyValue("--shape").match(/[\d.]+/g).map(Number)
            return { el, x: 0, y: 0, rest: [r[0], r[3], r[4], r[5]] }
        })
        const lean = (s, x, y) => gsap.to(s, { x, y, duration: 1.2, ease: "power3.out", overwrite: true, onUpdate: () => {
            const [a, b, c, d] = [s.rest[0] - s.x * 16, s.rest[1] - s.x * 16, s.rest[2] - s.y * 16, s.rest[3] - s.y * 14]
            s.el.style.setProperty("--shape", `${a}% ${100 - a}% ${100 - b}% ${b}% / ${c}% ${d}% ${100 - d}% ${100 - c}%`)
            const px = Math.min(34, s.el.offsetWidth * 0.13)
            s.el.style.setProperty("--lean", `translate(${s.x * px}px, ${s.y * px}px) rotate(${s.x * 10}deg)`)
        } })
        let active = null
        let held = false // a click on [data-notes] inside this area holds the shape where it is
        area.addEventListener("hold", (e) => {
            held = e.detail
            if (held) gsap.killTweensOf(shapes)
        })
        area.addEventListener("pointermove", (e) => {
            if (held) return
            let best = null
            shapes.forEach((s) => {
                const r = s.el.getBoundingClientRect()
                const dx = e.clientX - r.left - r.width / 2
                const dy = e.clientY - r.top - r.height / 2
                const far = Math.hypot(dx, dy)
                if (!best || far < best.far) best = { s, dx, dy, far, reach: Math.max(130, r.width) }
            })
            if (active && active !== best.s) lean(active, 0, 0)
            active = best.s
            lean(active, clamp(best.dx / best.reach), clamp(best.dy / best.reach))
        })
        area.addEventListener("pointerleave", () => { if (active && !held) lean(active, 0, 0); active = null })
    })

    // [data-notes]: notifications come and go, at most two at a time. They wait while the area is off screen.
    all("[data-notes]").forEach((area) => {
        const notes = all(".note", area)
        const EVERY = 2.8 // seconds between two notifications
        const STAY = 4 // seconds a notification stays before it fades
        const running = new Set()
        let current = 0
        let onScreen = area.getBoundingClientRect().top < window.innerHeight
        let waiting = false
        let stopped = false
        let pending = null

        const next = () => {
            if (!onScreen) {
                waiting = true
                return
            }
            const note = notes[current]
            current = (current + 1) % notes.length
            const show = gsap.timeline({ onComplete: () => running.delete(show) })
                .fromTo(note, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: 0.9, ease: "power2.out" })
                .to(note, { opacity: 0, y: -8, duration: 0.7, ease: "sine.in" }, STAY)
            running.add(show)
            pending = gsap.delayedCall(EVERY, next)
        }

        // A click anywhere on the photo stops or plays them. It is a real button, so the keyboard works too.
        const button = document.createElement("button")
        button.type = "button"
        button.className = "notes-toggle"
        button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="is-pause" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/><path class="is-play" d="M8 5l11 7-11 7z"/></svg>'
        const label = () => (button.title = stopped ? "Spustit oznámení" : "Zastavit oznámení") && button.setAttribute("aria-label", button.title)
        label()
        button.addEventListener("click", () => {
            stopped = !stopped
            label()
            // a pause or play sign flashes in the middle, as in a video player, so the click is seen to work
            button.classList.toggle("is-stopped", stopped)
            button.dispatchEvent(new CustomEvent("hold", { bubbles: true, detail: stopped })) // the organic shape listens too
            gsap.fromTo(button.firstElementChild, { opacity: 1, scale: 0.85 }, { opacity: 0, scale: 1.1, duration: 0.6, delay: 0.45, ease: "sine.in", overwrite: true })
            pending?.paused(stopped)
            running.forEach((show) => {
                if (!stopped) show.play()
                else if (show.time() < 0.9) show.tweenTo(0.95) // finishes appearing, then holds
                else if (show.time() < STAY) show.pause() // one that is already leaving may go
            })
        })
        area.append(button)

        gsap.set(notes, { opacity: 0 })
        pending = gsap.delayedCall(2.4, next)
        ScrollTrigger.create({
            trigger: area,
            start: "top bottom",
            end: "bottom top",
            onToggle: (self) => {
                onScreen = self.isActive
                if (onScreen && waiting) {
                    waiting = false
                    next()
                }
            },
        })
    })

    // [data-reveal]: cards fade up as they scroll into view
    gsap.set("[data-reveal]", { opacity: 0, y: 28 })
    ScrollTrigger.batch("[data-reveal]", { start: "top 88%", once: true, onEnter: (batch) => gsap.to(batch, { opacity: 1, y: 0, duration: 0.6, ease: "power2.out", stagger: 0.08, overwrite: true }) })

    // [data-handwritten="file.svg"]: hidden until its moment, then the self-writing file is loaded and shown
    all("[data-handwritten]").forEach((img) => img.classList.add("waits"))
    const write = (img) => {
        if (!img || img.dataset.written) return
        img.dataset.written = "1"
        img.addEventListener("load", () => img.classList.remove("waits"), { once: true })
        img.src = img.dataset.handwritten
    }
    all("[data-handwritten]").filter((img) => !img.closest("[data-finish]")).forEach((img) =>
        ScrollTrigger.create({ trigger: img.parentElement, start: "top 85%", once: true, onEnter: () => write(img) }))

    const confetti = (stage, left, top) => {
        const reach = Math.min(360, window.innerWidth * 0.45)
        for (let i = 0; i < 46; i++) {
            const bit = document.createElement("span")
            bit.className = "confetti"
            bit.setAttribute("aria-hidden", "true")
            Object.assign(bit.style, { left, top, backgroundColor: `var(--c${(i % 3) + 1})`, borderRadius: i % 3 ? "2px" : "50%" })
            stage.append(bit)
            const time = gsap.utils.random(1.5, 2.4)
            gsap.to(bit, { x: gsap.utils.random(-reach, reach), rotation: gsap.utils.random(-540, 540), duration: time, ease: "power2.out" })
            gsap.timeline({ onComplete: () => bit.remove() })
                .to(bit, { y: gsap.utils.random(-260, -80), duration: time * 0.38, ease: "power2.out" })
                .to(bit, { y: gsap.utils.random(60, 200), duration: time * 0.62, ease: "power1.in" })
                .to(bit, { opacity: 0, duration: time * 0.3 }, time * 0.7)
        }
    }

    // [data-timeline]: the scroll draws the line and each stop appears when the line reaches it.
    // Desktop: the section is pinned, then the scene slides up to [data-finish]. Phones: it draws while scrolling past.
    const timeline = document.querySelector("[data-timeline]")
    if (timeline) {
        const section = timeline.closest("section")
        const scene = timeline.parentElement
        const finish = document.querySelector("[data-finish]")
        const stops = all(".stop", timeline)
        let done = false
        timeline.classList.add("is-live")
        const celebrate = () => {
            if (!finish) return
            finish.classList.add("is-on")
            if (done) return
            done = true
            write(finish.querySelector("[data-handwritten]"))
            if (finish.dataset.finish === "confetti") confetti(finish, "50%", "0")
        }
        const draw = (part, small) => {
            // the path counts as 1000 long (pathLength), because GSAP rounds pixel values to whole numbers
            all("path", timeline).forEach((line) => { line.style.strokeDasharray = "1000 1100"; line.style.strokeDashoffset = 1015 * (1 - part) })
            stops.forEach((stop) => stop.classList.toggle("is-on", part >= Number(small ? stop.dataset.atSmall : stop.dataset.at)))
        }
        gsap.matchMedia().add({ wide: "(min-width: 1024px)", small: "(max-width: 1023px)" }, ({ conditions: { small } }) => {
            const drawn = { part: 0 }
            const step = { part: 1, ease: "none", onUpdate: () => draw(drawn.part, small) }
            draw(0, small)
            section.classList.toggle("is-pinned", !small)
            // a window too low for the scene gets the same story without the pin
            const fits = !small && section.offsetHeight <= window.innerHeight + 4
            section.classList.toggle("is-pinned", fits)
            if (!fits) {
                gsap.to(drawn, { ...step, scrollTrigger: { trigger: timeline, start: "top 72%", end: "bottom 78%", scrub: 0.8 } })
                if (finish) ScrollTrigger.create({ trigger: finish, start: "top 75%", once: true, onEnter: celebrate })
                return
            }
            const slide = () => {
                if (!finish) return 0
                const bottom = scene.offsetTop + scene.offsetHeight + finish.offsetHeight + 8
                return -Math.max(0, bottom + scene.offsetParent.offsetTop - window.innerHeight + 44)
            }
            gsap.timeline({
                scrollTrigger: { trigger: section, start: "top top", end: "+=200%", pin: true, anticipatePin: 1, scrub: 0.6, refreshPriority: 1, invalidateOnRefresh: true },
                onUpdate() { if (this.progress() > 0.78) celebrate(); else if (finish) finish.classList.remove("is-on") },
            })
                .to(drawn, { ...step, duration: 0.74 })
                .to(scene, { y: slide, duration: 0.24, ease: "sine.inOut" }, 0.58)
                .to({}, { duration: 0.18 }) // the finished scene stays for a moment
            return () => section.classList.remove("is-pinned")
        })
        ScrollTrigger.sort() // the pin adds height, so triggers below it must be measured after it
        ScrollTrigger.refresh()
    }

    // [data-marquee]: straps slide sideways with the scroll, every other one the opposite way, and rest when it rests
    all("[data-marquee]").forEach((row) => all(".band", row).forEach((band, i) => {
        const far = () => -band.clientWidth * 0.25
        gsap.fromTo(band.children, { x: () => (i % 2 ? far() : 0) }, { // the print and the weave move as one piece
            x: () => (i % 2 ? 0 : far()),
            ease: "none",
            scrollTrigger: { trigger: row, start: "top bottom", end: "bottom top", scrub: 0.6, invalidateOnRefresh: true },
        })
    }))

    // Lenis: smooth mouse wheel on the same clock as GSAP. Phones keep their own scrolling.
    if (window.Lenis && mouse) {
        const lenis = new Lenis({ autoRaf: false, lerp: 0.12, anchors: true })
        lenis.on("scroll", ScrollTrigger.update)
        gsap.ticker.add((time) => lenis.raf(time * 1000))
        gsap.ticker.lagSmoothing(0)
    }
})()
