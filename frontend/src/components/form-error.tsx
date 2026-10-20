type FormErrorProps = {
  message: string | null
  id?: string
}

export function FormError({ message, id }: FormErrorProps) {
  if (!message) {
    return null
  }

  return (
    <div
      id={id}
      role="alert"
      className="rounded-md bg-red-600 px-4 py-3 text-sm font-bold text-white"
    >
      {message}
    </div>
  )
}
