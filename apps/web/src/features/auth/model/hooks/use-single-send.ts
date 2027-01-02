import { useRef } from "react"

// Keeps a second press from sending the same request: it can come before the button is
// drawn as disabled
export function useSingleSend() {
  const isSent = useRef(false)
  return {
    isSent: () => isSent.current,
    sendOnce: (send: () => void) => {
      if (isSent.current) return
      isSent.current = true
      send()
    },
    // The request has ended, and the person can send it again
    allowAgain: () => {
      isSent.current = false
    },
  }
}
