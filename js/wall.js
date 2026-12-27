// Hero: a roll-up the visitor fills with partners. Empty places say "Přidat sponzora"; a click prints an invented company there.
// The roll-up is a 3D render (source/render-banner.py), one picture per rotation, listed in images/banner/turns.json.
// The print area is redrawn on top as a fabric sheet: a grid of points joined by threads, fixed along its top and bottom
// edge. It moves only when the cursor brushes it or a place is filled, then rests. Behind it is a second picture of the
// same roll-up without the print, so the pole shows when the fabric moves aside.
// Reduced motion: no movement, places fill at once.
// The roll-up stands in its own section; a sponsor's role shows once it is added.
// Page: <div data-wall>. Test page: wall.html, which calls SponzornaWall.mount(el) and changes values with set().
(() => {
    const WINE = "#7f1214", GOLD = "#f5c83f"
    // what each partner is called once added; an empty place only says "Přidat sponzora"
    const ROLES = ["Hlavní partner", "Sponzor", "Sponzor", "Sponzor", "Coffee partner", "Mediální partner"]
    const LOGOS = ["mrakovna", "datlik", "destnik", "jiskrarna", "kafemlejn", "zpravarna"] // invented companies, drawn by source/logos.py
    const SHOW = 900 // ms for one logo to arrive
    // the six places on the print, 0..1 across and 0..1 down: one wide, two rows of two, one wide
    const PLACES = [[0.09, 0.225, 0.91, 0.3736], [0.09, 0.3936, 0.488, 0.565], [0.512, 0.3936, 0.91, 0.565], [0.09, 0.585, 0.488, 0.7564], [0.512, 0.585, 0.91, 0.7564], [0.09, 0.7764, 0.91, 0.868]]
    const W = 1.05, H = 2.48, COLS = 14, ROWS = 30 // the fabric in metres, and its grid
    const TW = 1024, TH = 2048 // texture
    const DEFAULTS = {
        // values Peter set on wall.html, 27. 12. 2026
        slack: 0.15, // % the fabric is longer than its frame
        push: 47, // cursor
        click: 20, // filling a place
        settle: 85.5, // % of speed kept each step
        depth: 11.5, // cm the fabric can be pushed at most
        shade: 1.3, // how dark folds get
        shift: 0.2, // how far the print slides sideways when pushed
        headSize: 206, // the heading on the print, in print pixels (the print is 1670 wide)
        headSpace: 36, // its letter spacing, in thousandths of the letter size
        headY: 90, // its top edge, in print pixels from the top of the print
        yearSize: 114, // the gold line under it
        yearSpace: 35,
        yearY: 506,
        turn: 20, // which rendered rotation to show (images/banner/turns.json has one: it faces left, towards the headline)
    }
    // The pictures get the same ?v= as this script, so a new render is not hidden by the browser's cache.
    const stamp = (document.currentScript && document.currentScript.src.match(/\?v=.*/) || [""])[0]
    const image = (src) => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src + stamp })

    async function mount(root, values = {}) {
        const o = { ...DEFAULTS, ...values }
        const canvas = root.querySelector("canvas"), list = root.querySelector(".wall-keys"), status = list.querySelector("[role=status]")
        const calm = matchMedia("(prefers-reduced-motion: reduce)").matches
        const folder = root.dataset.images || "images/", banner = root.dataset.banner || folder + "banner/" // data-banner: another print, for print-options.html
        const [logos, spots, turns] = await Promise.all([image(folder + "logos.webp"), fetch(folder + "logos.json" + stamp).then((r) => r.json()), fetch(banner + "turns.json" + stamp, { cache: "no-store" }).then((r) => r.json())])
        const angles = Object.keys(turns).map(Number).sort((a, b) => a - b)
        // ---- the picture for one rotation -------------------------------------------------------------------------
        let shot = null, shotBack = null, SHOT = [1, 2], HM = [1, 0, 0, 0, 1, 0, 0, 0], shown = null
        const onShot = (u, v) => { const w = HM[6] * u + HM[7] * v + 1; return [(HM[0] * u + HM[1] * v + HM[2]) / w, (HM[3] * u + HM[4] * v + HM[5]) / w] } // print to picture
        const held = {}
        const view = async (degrees) => { // the rendered rotation nearest to the one asked for
            const angle = angles.reduce((best, a) => (Math.abs(a - degrees) < Math.abs(best - degrees) ? a : best))
            if (angle === shown) return false
            const file = "banner-" + (angle < 0 ? "n" : angle > 0 ? "p" : "") + Math.abs(angle)
            held[angle] ||= Promise.all([image(banner + file + ".webp"), image(banner + file + "-back.webp")])
            const [a, b] = await held[angle]
            if (angle !== angles.reduce((best, x) => (Math.abs(x - o.turn) < Math.abs(best - o.turn) ? x : best))) return false // a newer choice was made while this one loaded
            shot = a; shotBack = b; SHOT = turns[angle].size; HM = turns[angle].H; shown = angle
            return true
        }
        await Promise.all([view(o.turn), document.fonts.ready])
        await Promise.all(['800 60px "Bricolage Grotesque"', '600 30px "Bricolage Grotesque"'].map((f) => document.fonts.load(f, "Přidat"))).catch(() => {})

        // ---- places -----------------------------------------------------------------------------------------------
        const slots = (turns[shown].places || PLACES).map(([u0, v0, u1, v1]) => ({ u0, v0, u1, v1 }))
        let filled = slots.map(() => 0), hover = -1, focus = -1
        let finish = 0 // when the last place was taken
        const mark = (i) => spots[LOGOS[i]], role = (i) => ROLES[i]
        let wake = () => {}, poke = () => {}
        const label = (i) => {
            keys[i].textContent = filled[i] ? `${role(i)}: ${mark(i).name}` : `Přidat sponzora, místo ${i + 1}`
            if (filled[i]) keys[i].setAttribute("aria-disabled", "true"); else keys[i].removeAttribute("aria-disabled")
        }
        const fill = (i) => {
            if (i < 0 || filled[i]) return
            const now = performance.now(), last = filled.every((t, n) => t || n === i)
            filled[i] = now
            label(i)
            status.textContent = `${role(i)}: ${mark(i).name}.` + (last ? " Všechna místa jsou obsazená." : "")
            if (hover === i) { hover = -1; canvas.style.cursor = "" }
            const s = slots[i]
            poke(0.5, -o.click * 0.0007, (s.u0 + s.u1) / 2, (s.v0 + s.v1) / 2)
            if (last) finish = now + SHOW
            wake(true)
        }
        const keys = slots.map((_, i) => { // real buttons for keyboard and screen readers; the canvas shows their focus
            const key = document.createElement("button")
            key.type = "button"
            key.addEventListener("click", () => fill(i))
            key.addEventListener("focus", () => { focus = key.matches(":focus-visible") ? i : -1; wake(true) })
            key.addEventListener("blur", () => { focus = -1; wake(true) })
            list.insertBefore(key, status)
            return key
        })
        const empty = () => {
            filled = slots.map(() => 0)
            hover = -1
            finish = 0
            keys.forEach((_, i) => label(i))
            status.textContent = ""
        }
        empty()
        const slotAt = (u, v) => slots.findIndex((s) => u > s.u0 - 0.012 && u < s.u1 + 0.012 && v > s.v0 - 0.008 && v < s.v1 + 0.008)

        // ---- the print ----------------------------------------------------------------------------------------------
        const art = Object.assign(document.createElement("canvas"), { width: TW, height: TH }), g = art.getContext("2d")
        const over = Object.assign(document.createElement("canvas"), { width: TW, height: TH }), og = over.getContext("2d") // places and logos, laid over the render
        const place = (c, i, w, h, now) => { // one place, drawn in its own box of w × h
            const q = SHOT[0] / 548, r = Math.min(18 * q, h * 0.14) // q: sizes below were set on a render 548 px wide
            if (!filled[i]) {
                const on = hover === i || focus === i, two = w / h < 2, lines = two ? ["Přidat", "sponzora"] : ["Přidat sponzora"]
                c.beginPath()
                c.roundRect(2, 2, w - 4, h - 4, r)
                if (on) { c.fillStyle = "#efe9dc"; c.fill() }
                c.setLineDash([w / 26, w / 34])
                c.lineWidth = Math.max(2.5, w / 160)
                c.strokeStyle = on ? "#5c5d61" : "#8a8c90"
                c.stroke()
                c.setLineDash([])
                c.fillStyle = WINE
                c.strokeStyle = WINE
                c.textAlign = "center"
                c.textBaseline = "alphabetic"
                const px = two ? Math.min(h * 0.19, w / 6.9) : Math.min(h * 0.3, w / 11)
                const cy = two ? h * 0.3 : h / 2, arm = px * (two ? 0.5 : 0.36)
                c.font = `600 ${px}px "Bricolage Grotesque", sans-serif`
                const cx = two ? w / 2 : w / 2 - c.measureText(lines[0]).width / 2 - px * 0.25
                c.lineWidth = px * 0.14
                c.lineCap = "round"
                c.beginPath(); c.moveTo(cx - arm, cy); c.lineTo(cx + arm, cy); c.moveTo(cx, cy - arm); c.lineTo(cx, cy + arm); c.stroke()
                c.lineCap = "butt"
                if (two) lines.forEach((line, n) => c.fillText(line, w / 2, h * 0.64 + n * px * 1.08))
                else c.fillText(lines[0], w / 2 + px * 0.5, h / 2 + px * 0.34)
            } else {
                // The sign settles into place, the name rises from behind its own baseline, the role follows.
                const t = calm ? SHOW : now - filled[i]
                const part = (from, ms) => Math.max(0, Math.min(1, (t - from) / ms)), out = (x) => 1 - (1 - x) ** 4
                const m = mark(i), wide = w / h > 2
                // Same visual area for every logo, not the same width; in the small places all names stand on one line.
                const k = wide ? Math.min(w * 0.68 / m.w, h * (i ? 0.44 : 0.4) / m.h) : Math.min(w * 0.84 / m.w, h * 0.5 / m.h, Math.sqrt(w * w * 0.3 / (m.w * m.h)))
                const base = wide ? h * (i ? 0.38 : 0.43) + m.h * k / 2 : h * 0.66 + (m.h - m.base) * k
                const left = (w - m.w * k) / 2, top = base - m.h * k
                c.save()
                if (!i) { // the general partner's gold place opens from its middle
                    const g0 = out(part(0, 420)), x = 0.94 + 0.06 * g0
                    c.globalAlpha = g0
                    c.fillStyle = GOLD
                    c.beginPath(); c.roundRect(w * (1 - x) / 2, h * (1 - x) / 2, w * x, h * x, r); c.fill()
                }
                c.globalCompositeOperation = "multiply"
                const late = i ? 0 : 120, sign = part(late, 480), name = out(part(late + 170, 520))
                { // sign
                    const [x, y, sw, sh] = m.sign, z = 0.8 + 0.2 * out(sign), cx = left + (x + sw / 2) * k, cy = top + (y + sh / 2) * k
                    c.globalAlpha = Math.min(1, sign * 2.5)
                    if (sign) c.drawImage(logos, m.x + x, m.y + y, sw, sh, cx - sw * k * z / 2, cy - sh * k * z / 2, sw * k * z, sh * k * z)
                }
                { // name
                    const [x, y, sw, sh] = m.word
                    c.save()
                    c.beginPath(); c.rect(left + x * k - 3, top + y * k - 3, sw * k + 6, sh * k + 6); c.clip()
                    c.globalAlpha = Math.min(1, name * 1.5)
                    c.drawImage(logos, m.x + x, m.y + y, sw, sh, left + x * k, top + (y + sh * (1 - name)) * k, sw * k, sh * k)
                    c.restore()
                }
                c.globalCompositeOperation = "source-over"
                c.globalAlpha = part(late + 420, 340)
                c.font = `600 ${16.25 * q}px "Bricolage Grotesque", sans-serif`
                c.textAlign = "center"
                c.textBaseline = "alphabetic"
                c.fillStyle = i ? "#5a5653" : "#3a2c05"
                c.fillText(ROLES[i], w / 2, h * (i === 5 ? 0.96 : wide ? 0.88 : 0.86))
                c.restore()
            }
            if (focus === i) { c.beginPath(); c.roundRect(-5 * q, -5 * q, w + 10 * q, h + 10 * q, r + 5 * q); c.lineWidth = Math.max(4, w / 110); c.strokeStyle = "#000"; c.stroke() }
        }
        const paint = (now) => {
            og.setTransform(1, 0, 0, 1, 0, 0)
            og.clearRect(0, 0, TW, TH)
            slots.forEach((s, i) => { // the box is a parallelogram on the render; over one place that is close enough
                const a = onShot(s.u0, s.v0), b = onShot(s.u1, s.v0), c = onShot(s.u0, s.v1)
                const w = Math.hypot((b[0] - a[0]) * SHOT[0], (b[1] - a[1]) * SHOT[1]), h = Math.hypot((c[0] - a[0]) * SHOT[0], (c[1] - a[1]) * SHOT[1])
                og.setTransform((b[0] - a[0]) * TW / w, (b[1] - a[1]) * TH / w, (c[0] - a[0]) * TW / h, (c[1] - a[1]) * TH / h, a[0] * TW, a[1] * TH)
                place(og, i, w, h, now)
            })
            { // the Sponzorna logo at the foot of the print, in print pixels: badge with the slot and the S, then the name
                const a = onShot(0, 0.875), b = onShot(1, 0.875), c = onShot(0, 1), e = 172, x = 150, y = 82
                og.setTransform((b[0] - a[0]) * TW / 1670, (b[1] - a[1]) * TH / 1670, (c[0] - a[0]) * TW / 500, (c[1] - a[1]) * TH / 500, a[0] * TW, a[1] * TH)
                og.fillStyle = WINE
                og.beginPath(); og.roundRect(x, y, e * 0.78, e, e * 0.15); og.fill()
                og.fillStyle = "#fffdf8"
                og.beginPath(); og.roundRect(x + e * 0.78 * 0.29, y + e * 0.11, e * 0.78 * 0.42, e * 0.095, e); og.fill()
                og.textBaseline = "alphabetic"
                og.textAlign = "center"
                og.font = `800 ${e * 0.72}px "Bricolage Grotesque", sans-serif`
                if ("fontStretch" in og) og.fontStretch = "semi-condensed"
                if ("letterSpacing" in og) og.letterSpacing = "0px"
                og.fillText("S", x + e * 0.39, y + e * 0.875)
                og.textAlign = "left"
                og.fillStyle = "#000"
                og.font = `800 ${e * 0.8}px "Bricolage Grotesque", sans-serif`
                if ("fontStretch" in og) og.fontStretch = "condensed"
                if ("letterSpacing" in og) og.letterSpacing = `${-e * 0.8 * 0.02}px`
                og.fillText("Sponzorna", x + e * 0.78 + e * 0.22, y + e * 0.78)
                if ("fontStretch" in og) og.fontStretch = "normal"
                if ("letterSpacing" in og) og.letterSpacing = "0px"
            }
            g.globalCompositeOperation = "copy"
            g.drawImage(shot, 0, 0, TW, TH)
            g.globalCompositeOperation = "multiply" // so the render's light and shadow stay on the new print
            g.drawImage(over, 0, 0)
            g.globalCompositeOperation = "source-over"
            // The two lines on the burgundy block, in print pixels. Light text cannot be multiplied in, so it is laid on top.
            const a = onShot(0, 0), b = onShot(1, 0), c = onShot(0, 0.25)
            g.setTransform((b[0] - a[0]) * TW / 1670, (b[1] - a[1]) * TH / 1670, (c[0] - a[0]) * TW / 1000, (c[1] - a[1]) * TH / 1000, a[0] * TW, a[1] * TH)
            g.globalAlpha = 0.96
            g.textAlign = "left"
            g.textBaseline = "alphabetic"
            g.font = `800 ${o.headSize}px "Bricolage Grotesque", sans-serif`
            if ("fontStretch" in g) g.fontStretch = "condensed"
            if ("letterSpacing" in g) g.letterSpacing = `${o.headSize * o.headSpace / 1000}px`
            g.fillStyle = "#fffcf6"
            const top = o.headY + o.headSize * 0.8
            g.fillText("Partneři vaší", 150, top)
            g.fillText("konference", 150, top + o.headSize * 0.98)
            g.font = `800 ${o.yearSize}px "Bricolage Grotesque", sans-serif`
            if ("fontStretch" in g) g.fontStretch = "normal"
            if ("letterSpacing" in g) g.letterSpacing = `${o.yearSize * o.yearSpace / 1000}px`
            g.fillStyle = GOLD
            g.fillText("2. ročník", 153, o.yearY + o.yearSize * 0.9)
            g.globalAlpha = 1
            g.setTransform(1, 0, 0, 1, 0, 0)
            if ("fontStretch" in g) g.fontStretch = "normal"
            if ("letterSpacing" in g) g.letterSpacing = "0px"
        }
        const printing = (now) => !calm && filled.some((t) => t && now - t < SHOW + 100)
        const box = () => { // the render stands on the bottom edge of its area
            const k = Math.min(canvas.clientWidth / SHOT[0], canvas.clientHeight / SHOT[1])
            return { x: (canvas.clientWidth - SHOT[0] * k) / 2, y: canvas.clientHeight - SHOT[1] * k, w: SHOT[0] * k, h: SHOT[1] * k }
        }

        const gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true })
        if (!gl) { // no WebGL: the same picture, flat and still
            const flat = canvas.getContext("2d")
            const show = () => {
                const k = 2, b = box() // always two canvas pixels per CSS pixel: on a 1x or 1.25x screen the small print was soft
                canvas.width = canvas.clientWidth * k
                canvas.height = canvas.clientHeight * k
                paint(performance.now())
                flat.drawImage(art, 0, 0, TW, TH, b.x * k, b.y * k, b.w * k, b.h * k)
                if (printing(performance.now())) requestAnimationFrame(show)
            }
            const at = (e) => { // the places are found on the straight print, a few pixels off at most
                const b = box(), x = (e.offsetX - b.x) / b.w, y = (e.offsetY - b.y) / b.h
                return slots.findIndex((s) => { const p = onShot(s.u0, s.v0), q = onShot(s.u1, s.v1); return x > p[0] && x < q[0] && y > p[1] && y < q[1] })
            }
            wake = show
            canvas.addEventListener("pointermove", (e) => { const i = at(e), h = i >= 0 && !filled[i] ? i : -1; if (h !== hover) { hover = h; canvas.style.cursor = h < 0 ? "" : "pointer"; show() } })
            canvas.addEventListener("click", (e) => fill(at(e)))
            addEventListener("resize", show)
            show()
            return { async set(name, value) { o[name] = value; if (name === "turn" && (await view(value))) show() }, reset() { empty(); show() }, nudge() {}, values: () => ({ ...o }) }
        }

        // ---- fabric -------------------------------------------------------------------------------------------------
        const NX = COLS + 1, N = NX * (ROWS + 1), id = (i, j) => j * NX + i
        const pos = new Float32Array(N * 3), old = new Float32Array(N * 3)
        const fixed = (n) => n < NX || n >= N - NX
        const threads = [] // a, b, length, 1 if it runs down the sheet
        const dx = W / COLS, dy = H / ROWS
        for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
            if (i < COLS) threads.push(id(i, j), id(i + 1, j), dx, 0)
            if (j < ROWS) threads.push(id(i, j), id(i, j + 1), dy, 1)
            if (i < COLS && j < ROWS) threads.push(id(i, j), id(i + 1, j + 1), Math.hypot(dx, dy), 0, id(i + 1, j), id(i, j + 1), Math.hypot(dx, dy), 0)
        }
        const step = () => {
            let moved = 0
            const keep = o.settle / 100, loose = 1 + o.slack / 100
            for (let n = NX; n < N - NX; n++) for (let c = 0; c < 3; c++) {
                const k = n * 3 + c, v = (pos[k] - old[k]) * keep
                old[k] = pos[k]
                pos[k] += v
                moved = Math.max(moved, Math.abs(v))
            }
            for (let turn = 0; turn < 5; turn++) for (let t = 0; t < threads.length; t += 4) {
                const a = threads[t] * 3, b = threads[t + 1] * 3
                const x = pos[b] - pos[a], y = pos[b + 1] - pos[a + 1], z = pos[b + 2] - pos[a + 2], d = Math.hypot(x, y, z) || 1e-6
                const fa = fixed(threads[t]) ? 0 : 1, fb = fixed(threads[t + 1]) ? 0 : 1
                if (!(fa + fb)) continue
                const k = (d - threads[t + 2] * (threads[t + 3] ? loose : 1)) / d / (fa + fb)
                pos[a] += x * k * fa; pos[a + 1] += y * k * fa; pos[a + 2] += z * k * fa
                pos[b] -= x * k * fb; pos[b + 1] -= y * k * fb; pos[b + 2] -= z * k * fb
            }
            return moved
        }
        const hang = () => {
            for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
                const k = id(i, j) * 3
                pos[k] = old[k] = -W / 2 + W * i / COLS
                pos[k + 1] = old[k + 1] = H / 2 - H * j / ROWS
                pos[k + 2] = old[k + 2] = calm ? 0 : 0.004 * H * Math.sin(Math.PI * j / ROWS)
            }
            if (!calm) for (let i = 0; i < 240; i++) step() // it is at rest before it is first shown
        }
        poke = (reach, push, u = 0.5, v = 0.5) => { // a soft push around one point of the print, never deeper than the limit
            if (calm) return
            const r = reach * H / 2.25, limit = -o.depth / 100, cx = (u - 0.5) * W, cy = (0.5 - v) * H
            for (let n = NX; n < N - NX; n++) {
                const far = Math.hypot(pos[n * 3] - cx, pos[n * 3 + 1] - cy) / r
                if (far < 1) pos[n * 3 + 2] = Math.max(Math.min(limit, pos[n * 3 + 2]), pos[n * 3 + 2] + push * (1 - far * far) ** 2)
            }
        }
        hang()

        // ---- drawing: every corner is placed here, the shader only paints --------------------------------------------
        const shader = (kind, code) => { const s = gl.createShader(kind); gl.shaderSource(s, code); gl.compileShader(s); return s }
        const prog = gl.createProgram()
        gl.attachShader(prog, shader(gl.VERTEX_SHADER, "attribute vec2 p;attribute vec3 t;varying vec2 v;varying float s;void main(){v=t.xy;s=t.z;gl_Position=vec4(p,0.0,1.0);}"))
        gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, "precision mediump float;uniform sampler2D x;varying vec2 v;varying float s;void main(){vec4 c=texture2D(x,v);gl_FragColor=vec4(c.rgb*s*mix(1.02,0.93,smoothstep(0.35,0.85,v.x)),c.a);}"))
        gl.linkProgram(prog)
        gl.useProgram(prog)
        const atP = gl.getAttribLocation(prog, "p"), atT = gl.getAttribLocation(prog, "t")
        gl.enableVertexAttribArray(atP)
        gl.enableVertexAttribArray(atT)
        gl.enable(gl.BLEND)
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
        gl.clearColor(0, 0, 0, 0)
        const sharp = gl.getExtension("EXT_texture_filter_anisotropic")
        const texture = () => {
            const t = gl.createTexture()
            gl.bindTexture(gl.TEXTURE_2D, t)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
            if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4)
            return t
        }
        const send = (t, from) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, from); gl.generateMipmap(gl.TEXTURE_2D) }
        const main = texture(), stand = texture()
        const print = (now) => { paint(now); send(main, art) }
        const backdrop = () => { // the stand without the print, for behind the fabric
            const c = Object.assign(document.createElement("canvas"), { width: TW, height: TH })
            const x = c.getContext("2d")
            x.shadowColor = "#0005"; x.shadowBlur = 44; x.shadowOffsetX = 14; x.shadowOffsetY = 12
            x.drawImage(shotBack, 0, 0, TW, TH)
            send(stand, c)
        }
        backdrop()

        const tris = []
        for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) tris.push(id(i, j), id(i, j + 1), id(i + 1, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1))
        const sheet = { data: new Float32Array(N * 5), buffer: gl.createBuffer(), index: gl.createBuffer(), count: tris.length }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, sheet.index)
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(tris), gl.STATIC_DRAW)
        const whole = { buffer: gl.createBuffer(), index: gl.createBuffer(), count: 6 } // the whole picture, behind the fabric
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, whole.index)
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 2, 1, 1, 2, 3]), gl.STATIC_DRAW)
        const use = (part) => {
            gl.bindBuffer(gl.ARRAY_BUFFER, part.buffer)
            gl.vertexAttribPointer(atP, 2, gl.FLOAT, false, 20, 0)
            gl.vertexAttribPointer(atT, 3, gl.FLOAT, false, 20, 8)
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.index)
            gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_SHORT, 0)
        }

        let wide = 0, high = 0, clip = null
        const fit = () => {
            const k = 2 // always two canvas pixels per CSS pixel: on a 1x or 1.25x screen the small print was soft
            wide = canvas.clientWidth
            high = canvas.clientHeight
            if (!wide || !high) return false
            canvas.width = wide * k
            canvas.height = high * k
            gl.viewport(0, 0, canvas.width, canvas.height)
            const b = box()
            clip = (fx, fy) => [(b.x + fx * b.w) / wide * 2 - 1, 1 - (b.y + fy * b.h) / high * 2] // part of the picture to the canvas
            gl.bindBuffer(gl.ARRAY_BUFFER, whole.buffer)
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...clip(0, 0), 0, 0, 1, ...clip(1, 0), 1, 0, 1, ...clip(0, 1), 0, 1, 1, ...clip(1, 1), 1, 1, 1]), gl.STATIC_DRAW)
            return true
        }
        const draw = () => {
            const d = sheet.data
            for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
                const n = id(i, j), k = n * 3, a = id(Math.max(0, i - 1), j) * 3 + 2, b = id(Math.min(COLS, i + 1), j) * 3 + 2, c = id(i, Math.max(0, j - 1)) * 3 + 2, e = id(i, Math.min(ROWS, j + 1)) * 3 + 2
                const across = (pos[b] - pos[a]) / (dx * (i && i < COLS ? 2 : 1)), up = (pos[c] - pos[e]) / (dy * (j && j < ROWS ? 2 : 1)) // how the sheet leans here
                const u = (pos[k] + W / 2) / W, v = (H / 2 - pos[k + 1]) / H, at = onShot(u + pos[k + 2] * o.shift, v), from = onShot(u, v), p = clip(at[0], at[1])
                d[n * 5] = p[0]; d[n * 5 + 1] = p[1]; d[n * 5 + 2] = from[0]; d[n * 5 + 3] = from[1]
                d[n * 5 + 4] = Math.max(0.5, Math.min(1.25, 1 + o.shade * (0.5 * across - 0.45 * up))) // light from the upper left
            }
            gl.clear(gl.COLOR_BUFFER_BIT)
            gl.bindTexture(gl.TEXTURE_2D, stand)
            use(whole)
            gl.bindTexture(gl.TEXTURE_2D, main)
            gl.bindBuffer(gl.ARRAY_BUFFER, sheet.buffer)
            gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW)
            use(sheet)
        }

        let running = false, still = 0, dirty = true
        const tick = (now) => {
            const wave = finish ? (now - finish) / 900 : -1
            if (!calm && wave > 0 && wave < 1) poke(0.5, -0.011 * Math.sin(Math.PI * wave), 0.5, wave) // all places taken: one wave runs down
            const waiting = !calm && finish && wave < 1
            const moving = calm ? 0 : step()
            still = moving < 0.00001 * H ? still + 1 : 0
            if (dirty || printing(now)) { print(now); dirty = false }
            draw()
            running = still < 20 || printing(now) || waiting
            if (running) requestAnimationFrame(tick)
        }
        wake = (repaint) => {
            if (repaint) dirty = true
            still = 0
            if (running) return
            running = true
            requestAnimationFrame(tick)
        }

        const pick = (e) => { // which point of the print is under the pointer
            const r = canvas.getBoundingClientRect(), x = (e.clientX - r.left) / wide * 2 - 1, y = 1 - (e.clientY - r.top) / high * 2, d = sheet.data
            let best = -1, near = Infinity
            for (let n = 0; n < N; n++) {
                const far = ((d[n * 5] - x) * wide) ** 2 + ((d[n * 5 + 1] - y) * high) ** 2
                if (far < near) { near = far; best = n }
            }
            const cell = Math.abs(d[5] - d[0]) * wide / 2 // one square of the grid, in pixels
            return near > (cell * 2.4) ** 2 ? null : { u: (best % NX) / COLS, v: Math.floor(best / NX) / ROWS }
        }
        let was = null
        canvas.addEventListener("pointermove", (e) => {
            const at = pick(e), i = at ? slotAt(at.u, at.v) : -1, h = i >= 0 && !filled[i] ? i : -1
            if (h !== hover) { hover = h; canvas.style.cursor = h < 0 ? "" : "pointer"; wake(true) }
            if (at && was && e.pointerType === "mouse") {
                const speed = Math.min(40, Math.hypot(e.clientX - was.x, e.clientY - was.y))
                if (speed > 1 && o.push) { poke(1.6, -o.push * 0.000001 * speed); wake() }
            }
            was = { x: e.clientX, y: e.clientY }
        })
        canvas.addEventListener("pointerleave", () => { was = null; if (hover >= 0) { hover = -1; canvas.style.cursor = ""; wake(true) } })
        canvas.addEventListener("click", (e) => { const at = pick(e); if (at) fill(slotAt(at.u, at.v)) })
        new ResizeObserver(() => { if (fit()) wake() }).observe(canvas)
        if (fit()) wake(true)
        root.classList.add("is-live")

        return {
            async set(name, value) { // the test page changes one value at a time
                o[name] = value
                if (name === "turn") { if (!(await view(value))) return; backdrop(); fit() }
                if (name === "slack") hang()
                wake(true)
            },
            reset() { empty(); hang(); wake(true) },
            nudge() { poke(1.3, -o.click * 0.001); wake() },
            values: () => ({ ...o }),
            angles,
        }
    }

    window.SponzornaWall = { mount, DEFAULTS }
    document.querySelectorAll("[data-wall]:not([data-lab])").forEach((root) => mount(root))
})()
