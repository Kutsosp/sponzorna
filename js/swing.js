// Hanging badges. The strap is a chain of points, so it bends and goes slack like fabric; the card is one stiff weight
// at its end. A passing cursor pushes it, and it can be dragged and let go. Nothing runs while everything is still.
// Without JavaScript or with reduced motion the badges simply hang.
(async () => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const G = 5200, STEP = 1 / 120, WIDE = 44, limit = (v, m) => Math.max(-m, Math.min(m, v))
    const weave = new Image()
    weave.src = "images/weave.png"
    await Promise.all([weave.decode(), document.fonts.ready, document.fonts.load('800 17px "Archivo"')])

    function make(el) {
        const b = { el, sw: el.querySelector(".sw"), cw: el.querySelector(".cw"), card: el.querySelector(".cd"), rope: el.querySelector(".rope"), plate: el.querySelector(".plate"), awake: false, drag: null, twist: 0, spin: 0 }
        b.setup = () => {
            const dpr = Math.min(2, devicePixelRatio || 1)
            b.len = parseFloat(getComputedStyle(el).getPropertyValue("--drop"))
            b.n = Math.max(3, Math.round(b.len / 15))
            b.reach = b.len + 8 // strap plus steel plate, down to the swivel
            b.seg = b.reach / b.n
            b.arm = b.cw.offsetTop - 20 + b.cw.offsetHeight * 0.5
            b.side = b.len + 60
            b.dpr = dpr
            b.rope.width = b.side * 2 * dpr
            b.rope.height = (b.len + 60) * dpr
            b.rope.style.width = `${b.side * 2}px`
            b.rope.style.height = `${b.len + 60}px`
            b.rest()
            b.cloth = fabric(b)
            draw(b)
            el.classList.add("is-live")
        }
        b.rest = () => { // points 0..n run down the strap, the last one is the middle of the card
            b.p = Array.from({ length: b.n + 2 }, (_, i) => {
                const y = i <= b.n ? i * b.seg : b.reach + b.arm
                return { x: 0, y, px: 0, py: y, m: i === 0 ? 0 : i <= b.n ? 1 : 0.05 }
            })
        }
        b.setup()
        return b
    }

    function fabric(b) { // the flat strap: colour, print, weave, stitches
        const c = document.createElement("canvas"), k = b.dpr, h = b.len + 30
        c.width = WIDE * k
        c.height = h * k
        const g = c.getContext("2d")
        g.scale(k, k)
        g.fillStyle = getComputedStyle(b.el.querySelector(".strap")).backgroundColor
        g.fillRect(0, 0, WIDE, h)
        g.save()
        g.translate(WIDE / 2, h - 34)
        g.rotate(Math.PI / 2)
        g.textAlign = "right"
        g.textBaseline = "middle"
        g.fillStyle = getComputedStyle(b.el.querySelector(".strap span")).color
        g.font = '800 17px "Archivo"'
        if ("letterSpacing" in g) g.letterSpacing = "1.2px"
        g.fillText("SPONZORNA\u00a0\u00a0\u00a0\u00a0SPONZORNA\u00a0\u00a0\u00a0\u00a0SPONZORNA", 0, 1)
        g.restore()
        for (let y = h - 120; y > -120; y -= 120) g.drawImage(weave, 0, y, WIDE, 120)
        g.strokeStyle = "#ffffff99"
        g.lineWidth = 1.5
        g.setLineDash([3.5, 2.5])
        for (const y of [h - 14, h - 24]) { g.beginPath(); g.moveTo(3, y); g.lineTo(WIDE - 3, y); g.stroke() }
        return c
    }

    // keep two points at a distance; m = how easily each gives way. slack: only push apart, softly
    const pull = (a, b, l, slack) => {
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1e-4, w = a.m + b.m
        if (!w || (slack && d >= l)) return
        const k = (d - l) / d / w * (slack ? 0.25 : 1)
        a.x += dx * k * a.m; a.y += dy * k * a.m
        b.x -= dx * k * b.m; b.y -= dy * k * b.m
    }
    const step = (b) => {
        const p = b.p, n = b.n, end = p[n + 1]
        for (let i = 1; i <= n + 1; i++) {
            const q = p[i], keep = i > n ? 0.9935 : 0.975, x = q.x, y = q.y // air and fabric friction
            q.x += (x - q.px) * keep
            q.y += (y - q.py) * keep + G * STEP * STEP
            q.px = x; q.py = y
        }
        if (b.drag) {
            const far = (b.reach + b.arm) * 1.01, r = Math.hypot(b.drag.x, b.drag.y), s = r > far ? far / r : 1
            end.x += (b.drag.x * s - end.x) * 0.3
            end.y += (b.drag.y * s - end.y) * 0.3
        }
        for (let k = 0; k < 26; k++) {
            for (let i = n; i >= 0; i--) pull(p[i], p[i + 1], i === n ? b.arm : b.seg)
            if (k % 4 === 0) for (let i = 0; i < n - 1; i++) pull(p[i], p[i + 2], b.seg * 1.85, true) // webbing resists sharp folds
        }
        b.spin += (-b.twist * 60 - b.spin * 2.2) * STEP
        b.twist += b.spin * STEP // the strap twists and unwinds
    }

    const mirror = (a, b) => ({ x: a.x * 2 - b.x, y: a.y * 2 - b.y })
    const curve = (p, n, t) => { // smooth line through the strap points
        const i = Math.min(n - 1, Math.floor(t)), f = t - i
        const a = i ? p[i - 1] : { x: p[1].x, y: p[0].y * 2 - p[1].y }, // it leaves the bar straight down
             b = p[i], c = p[i + 1], d = i + 2 <= n ? p[i + 2] : mirror(p[n], p[n - 1])
        const h = (k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)
        return { x: h("x"), y: h("y") }
    }
    function draw(b) {
        const p = b.p, n = b.n, k = b.dpr, g = b.rope.getContext("2d"), end = p[n], card = p[n + 1]
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.clearRect(0, 0, b.rope.width, b.rope.height)
        // A ribbon of thin slices. Each slice is cut along the smoothed direction, not across its own, so in a bend both edges
        // run in one curve and no corner sticks out; the first cut is level with the bar.
        const slices = Math.ceil(b.len)
        let was = { x: 0, y: 0 }, bend = Math.PI / 2, cut = Math.PI / 2
        for (let s = 1; s <= slices; s++) {
            const t = s / slices, q = curve(p, n, t * n * b.len / b.reach)
            const dx = q.x - was.x, dy = q.y - was.y, l = Math.hypot(dx, dy) || 1e-4
            let a = Math.atan2(dy, dx)
            if (a < -Math.PI / 2) a += Math.PI * 2 // so a strap thrown up to the left does not jump by a full turn
            cut += (a - cut) * 0.075
            const w = WIDE * Math.max(0.12, Math.abs(Math.cos(b.twist * t)))
            g.setTransform(Math.sin(cut) * k, -Math.cos(cut) * k, dx / l * k, dy / l * k, (b.side + was.x) * k, was.y * k)
            g.drawImage(b.cloth, 0, (26 + (s - 1) / slices * b.len) * k, WIDE * k, b.len / slices * k, -w / 2, -0.4, w, l + 1.3)
            const shade = limit((a - bend) * 4 + b.twist * t * 0.25 + (a - Math.PI / 2) * 0.12, 0.34) // folds catch or lose light
            if (Math.abs(shade) > 0.015) {
                g.fillStyle = shade > 0 ? `rgba(0,0,0,${shade})` : `rgba(255,255,255,${-shade * 0.6})`
                g.fillRect(-w / 2, -0.4, w, l + 0.6)
            }
            bend = a
            was = q
        }
        // the shadow of the bar on the strap
        g.setTransform(k, 0, 0, k, 0, 0)
        g.globalCompositeOperation = "source-atop"
        const dim = g.createLinearGradient(0, 0, 0, 12)
        dim.addColorStop(0, "#0006")
        dim.addColorStop(1, "#0000")
        g.fillStyle = dim
        g.fillRect(0, 0, b.side * 2, 12)
        g.globalCompositeOperation = "source-over"
        const lean = Math.atan2(-(card.x - end.x), card.y - end.y)
        b.sw.style.transform = `translate(${end.x}px,${end.y - b.reach}px) rotate(${lean}rad)`
        b.plate.style.transform = `rotate(${Math.atan2(-(end.x - p[n - 1].x), end.y - p[n - 1].y) - lean}rad)` // the plate follows the strap, the ring follows the card
        b.cw.style.transform = b.twist ? `perspective(900px) rotateY(${b.twist}rad)` : ""
        b.sw.style.setProperty("--gl", `${50 + lean * 130 + b.twist * 90}%`) // light slides along the steel
    }

    const badges = [...document.querySelectorAll(".hang")].filter((el) => !el.closest(".cloth")).map(make)
    let last = 0, spare = 0, running = false
    const frame = (now) => {
        spare += Math.min(0.05, Math.max(0, now - last) / 1000)
        last = now
        const live = badges.filter((b) => b.awake)
        for (; spare >= STEP; spare -= STEP) live.forEach(step)
        live.forEach((b) => {
            const speed = Math.max(...b.p.map((q) => Math.abs(q.x - q.px) + Math.abs(q.y - q.py)))
            if (!b.drag && speed < 0.02 && Math.abs(b.p[b.n + 1].x) < 0.5 && Math.abs(b.twist) + Math.abs(b.spin) < 0.006) {
                b.rest()
                b.twist = b.spin = 0
                b.awake = false
            }
            draw(b)
        })
        running = badges.some((b) => b.awake)
        if (running) requestAnimationFrame(frame)
    }
    const wake = (b) => {
        b.awake = true
        if (running) return
        running = true
        last = performance.now()
        spare = 0
        requestAnimationFrame(frame)
    }
    const kick = (b, vx) => { b.p[b.n + 1].px -= vx * STEP; b.p[b.n].px -= vx * 0.4 * STEP; wake(b) }

    badges.forEach((b) => {
        const end = () => b.p[b.n + 1]
        const local = (e) => { const r = b.el.getBoundingClientRect(); const z = b.el.currentCSSZoom || 1; return { x: (e.clientX - r.left - r.width / 2) / z, y: (e.clientY - r.top) / z, t: e.timeStamp } } // the badges are drawn at 80 % (css/layout.css)
        let was = null
        b.card.addEventListener("pointerdown", (e) => {
            if (e.button) return
            const p = local(e)
            b.grab = { x: p.x - end().x, y: p.y - end().y }
            b.drag = { x: end().x, y: end().y }
            was = p
            b.card.setPointerCapture(e.pointerId)
            b.el.classList.add("is-held")
            wake(b)
        })
        b.card.addEventListener("pointermove", (e) => {
            const p = local(e), dx = was ? p.x - was.x : 0
            if (b.drag) {
                b.drag = { x: p.x - b.grab.x, y: p.y - b.grab.y }
                b.spin += limit(dx * b.grab.x * 0.0012, 0.7)
            } else if (e.pointerType === "mouse" && was && p.t > was.t) {
                const vx = limit(dx / (p.t - was.t) * 1000, 2600), off = (p.x - end().x) / b.card.offsetWidth
                kick(b, vx * 0.07)
                b.spin += limit(vx * off * 0.0011, 0.9) // off-centre pushes twist it
            }
            was = p
        })
        const drop = () => { b.drag = null; was = null; b.el.classList.remove("is-held") }
        b.card.addEventListener("pointerleave", () => { if (!b.drag) was = null })
        b.card.addEventListener("pointerup", drop)
        b.card.addEventListener("pointercancel", drop)
        new IntersectionObserver(([e], o) => { // a small sway when it first comes into view
            if (!e.isIntersecting) return
            o.disconnect()
            setTimeout(() => kick(b, 140 + Math.random() * 120), Math.random() * 300)
        }, { threshold: 0.6 }).observe(b.card)
    })
    let wide = innerWidth
    addEventListener("resize", () => {
        if (innerWidth === wide) return
        wide = innerWidth
        badges.forEach((b) => { b.drag = null; b.setup() })
    })
})()
