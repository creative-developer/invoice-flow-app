import { useEffect, useRef } from "react"

// For the title of one state of a page. It takes the focus when the state appears, so
// that a screen reader reads it out, and a keyboard goes on from it when the button that
// was pressed is gone. Give each state a `key` of its own
export function useTitleFocus(isWanted = true) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    // Not from a field: the page can be filled in before its scripts have loaded
    if (isWanted && document.activeElement === document.body) {
      title.current?.focus()
    }
  }, [isWanted])
  return title
}
