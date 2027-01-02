import { useEffect, useRef } from "react"

import { focusPageTitle } from "../../model/helpers/focus-page-title"

// "Try again" of a guard. When the page opens, the pressed button is gone, and a keyboard
// goes on from the title
export function useRetry(refetch: () => unknown, isOpen: boolean) {
  const isPressed = useRef(false)

  useEffect(() => {
    if (!isOpen || !isPressed.current) return
    isPressed.current = false
    if (document.activeElement === document.body) focusPageTitle()
  }, [isOpen])

  return () => {
    isPressed.current = true
    void refetch()
  }
}
