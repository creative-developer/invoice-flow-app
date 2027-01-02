// For when what had the focus goes away, and nothing takes its place
export function focusPageTitle() {
  const title = document.querySelector("h1")
  if (!title) return
  title.tabIndex = -1
  title.focus({ preventScroll: true })
}
