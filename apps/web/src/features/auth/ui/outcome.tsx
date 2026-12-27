import { useEffect, useId, useRef, type ReactNode } from "react"

type OutcomeProps = { title: string; text?: ReactNode; children: ReactNode }

// One state of the page. Give each a `key` of its own: the title takes the focus when
// the state appears, so that a screen reader reads it out, and a keyboard goes on from
// it when the button that was pressed is gone
export function Outcome({ title, text, children }: OutcomeProps) {
  const textId = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    // Not from a field: the page can be filled in before its scripts have loaded
    if (document.activeElement === document.body) heading.current?.focus()
  }, [])

  return (
    <>
      <h1
        ref={heading}
        tabIndex={-1}
        aria-describedby={text ? textId : undefined}
        className="text-[28px] leading-9 font-bold tracking-tight outline-none sm:text-3xl"
      >
        {title}
      </h1>
      {text && (
        <p
          id={textId}
          className="mt-3 text-sm leading-6 wrap-anywhere text-muted-foreground"
        >
          {text}
        </p>
      )}
      <div className="mt-8 space-y-5">{children}</div>
    </>
  )
}
