// Contact form: our own messages under the fields instead of the browser's pop-ups
document.querySelectorAll("form[data-endpoint]").forEach((form) => {
    form.noValidate = true
    const inputs = [...form.querySelectorAll("[data-missing]")]
    const check = (input) => {
        const v = input.validity, text = v.valid ? "" : v.valueMissing ? input.dataset.missing : input.dataset.wrong || input.dataset.missing
        document.getElementById(input.getAttribute("aria-describedby")).textContent = text
        if (text) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid")
        return !text
    }
    inputs.forEach((input) => input.addEventListener("input", () => { if (input.hasAttribute("aria-invalid")) check(input) }))
    // on the document, in the capture phase: it runs before the sending code in main.js
    document.addEventListener("submit", (e) => {
        if (e.target !== form) return
        const wrong = inputs.filter((input) => !check(input))
        if (!wrong.length) return
        e.preventDefault()
        e.stopImmediatePropagation()
        form.querySelector(".form-status").textContent = ""
        wrong[0].focus()
    }, true)
})
