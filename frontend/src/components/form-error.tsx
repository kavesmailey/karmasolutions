"use client"

type FormErrorProps = {
  message: string | null
  id?: string
  onClose?: () => void
}

export function FormError({ message, id, onClose }: FormErrorProps) {
  if (!message) {
    return null
  }

  return (
    <div
      id={id}
      role="alert"
      className="flex items-start justify-between gap-3 rounded-md bg-destructive px-4 py-3 text-sm font-bold text-white"
    >
      <span>{message}</span>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن"
          className="shrink-0 leading-none opacity-80 hover:opacity-100"
        >
          ✕
        </button>
      )}
    </div>
  )
}
