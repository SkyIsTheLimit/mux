export function ChatTitle({ title }: { title?: string | null }) {
  const label = title?.trim() || 'Untitled'
  return (
    <h1
      title={label}
      className="max-w-[calc(100%_-_6rem)] truncate rounded-xl border bg-card px-5 py-1 text-base"
    >
      {label}
    </h1>
  )
}
