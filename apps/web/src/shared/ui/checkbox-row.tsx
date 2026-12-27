import { Check } from "lucide-react"
import { useId, type ComponentProps } from "react"

type CheckboxRowProps = Omit<ComponentProps<"input">, "type"> & {
  label: string
}

export function CheckboxRow({ label, ...props }: CheckboxRowProps) {
  const id = useId()
  return (
    <div className="relative flex min-h-9 items-center">
      <input
        id={id}
        type="checkbox"
        className="peer size-5 shrink-0 cursor-pointer appearance-none rounded-[5px] border border-checkbox bg-background outline-ring checked:border-primary checked:bg-primary focus-visible:outline-2 disabled:cursor-default disabled:border-border disabled:bg-muted"
        {...props}
      />
      <Check
        size={14}
        className="pointer-events-none invisible absolute left-[3px] text-primary-foreground peer-checked:visible"
        aria-hidden
      />
      {/* The padding, not a gap: a press between the two counts as well */}
      <label
        htmlFor={id}
        className="cursor-pointer py-2 pl-2.5 type-body peer-disabled:cursor-default peer-disabled:text-disabled-foreground"
      >
        {label}
      </label>
    </div>
  )
}
