import { useId, type ComponentProps, type ReactNode } from "react"

import { StatusIcon } from "@shared/ui/status-icon"

import { useTitleFocus } from "../model/hooks/use-title-focus"
import { pagePlaces } from "./page-places"

type OutcomeProps = ComponentProps<typeof StatusIcon> & {
  title: ReactNode
  text?: ReactNode
  // What the person can do next
  children?: ReactNode
}

// A page that tells what came of an emailed link. One state of the page: give each a
// `key` of its own, see `useTitleFocus`
export function Outcome({ title, text, children, ...icon }: OutcomeProps) {
  const textId = useId()
  const titleRef = useTitleFocus()

  return (
    <div className={pagePlaces.status}>
      <div className="flex flex-col gap-6">
        <StatusIcon {...icon} />
        <div>
          <h1
            ref={titleRef}
            tabIndex={-1}
            aria-describedby={text ? textId : undefined}
            className="type-h2 outline-none"
          >
            {title}
          </h1>
          {text && (
            <p
              id={textId}
              className="mt-2.5 type-body wrap-anywhere text-muted-foreground"
            >
              {text}
            </p>
          )}
        </div>
        {children}
      </div>
    </div>
  )
}
