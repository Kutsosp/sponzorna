// Page basics that must work without any animation: menu, navbar, form.
const nav = document.querySelector(".nav")
const menu = document.querySelector(".menu")
const toggle = document.querySelector(".menu-toggle")

const setMenu = (open) => {
    menu.classList.toggle("is-open", open)
    toggle.setAttribute("aria-expanded", String(open))
    toggle.setAttribute("aria-label", open ? "Zavřít menu" : "Otevřít menu")
    toggle.textContent = open ? "×" : "≡"
}
toggle.addEventListener("click", (e) => { e.stopPropagation(); setMenu(!menu.classList.contains("is-open")) })
menu.addEventListener("click", (e) => e.target.closest("a") && setMenu(false))
window.addEventListener("click", (e) => !menu.contains(e.target) && setMenu(false))
window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && menu.classList.contains("is-open")) { setMenu(false); toggle.focus() }
})

const markScrolled = () => nav.classList.toggle("is-stuck", window.scrollY > 8)
window.addEventListener("scroll", markScrolled, { passive: true })
markScrolled()

// Form: set data-endpoint to the address that receives requests. Until then it says that nothing was sent.
document.querySelectorAll("form[data-endpoint]").forEach((form) => form.addEventListener("submit", async (e) => {
    e.preventDefault()
    const status = form.querySelector(".form-status")
    const button = form.querySelector("button")
    if (!form.dataset.endpoint) { status.textContent = "Formulář zatím není napojený, nic se neodeslalo."; return }
    button.disabled = true
    status.textContent = "Odesíláme…"
    try {
        const response = await fetch(form.dataset.endpoint, { method: "POST", body: new FormData(form) })
        if (!response.ok) throw new Error(response.status)
        form.classList.add("is-sent")
        status.textContent = form.dataset.done
    } catch {
        status.textContent = "Odeslání se nepovedlo. Zkuste to prosím znovu."
        button.disabled = false
    }
}))

// Past events: Embla turns the row into a carousel. Without it the row stays a plain sideways scroll.
document.querySelectorAll("[data-events]").forEach((view) => {
    if (!window.EmblaCarousel) return
    const section = view.closest(".events")
    const prev = section.querySelector("[data-events-prev]")
    const next = section.querySelector("[data-events-next]")
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    // the wheel plugin moves the row on a sideways swipe of a touchpad or a sideways wheel; up and down still scrolls the page
    const embla = EmblaCarousel(view, { align: "start", containScroll: "trimSnaps", duration: still ? 0 : 25 }, window.EmblaCarouselWheelGestures ? [EmblaCarouselWheelGestures()] : [])
    const mark = () => { prev.disabled = !embla.canScrollPrev(); next.disabled = !embla.canScrollNext() }
    prev.addEventListener("click", () => embla.scrollPrev())
    next.addEventListener("click", () => embla.scrollNext())
    view.addEventListener("keydown", (e) => {
        if (e.key === "ArrowLeft") embla.scrollPrev()
        if (e.key === "ArrowRight") embla.scrollNext()
    })
    embla.on("select", mark).on("reInit", mark)
    section.classList.add("is-ready")
    mark()
})
