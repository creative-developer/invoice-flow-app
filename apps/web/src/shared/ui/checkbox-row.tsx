import { useId, type ComponentProps } from "react"

type CheckboxRowProps = Omit<ComponentProps<"input">, "type"> & {
  label: string
}

export function CheckboxRow({ label, ...props }: CheckboxRowProps) {
  const id = useId()
  return (
    <div className="flex min-h-6 items-center text-sm font-medium">
      <input
        id={id}
        type="checkbox"
        className="size-[18px] shrink-0 cursor-pointer rounded-sm accent-primary outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
        {...props}
      />
      {/* The padding, not a gap: a press between the two counts as well */}
      <label htmlFor={id} className="cursor-pointer py-0.5 pl-3">
        {label}
      </label>
    </div>
  )
}
