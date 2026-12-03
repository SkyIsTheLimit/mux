export function UserMessageActivity({ text }: { text: string }) {
  return (
    <p className="ml-auto w-fit max-w-[90%] rounded-2xl bg-muted px-3 py-2 text-sm whitespace-pre-wrap wrap-anywhere">
      <span className="sr-only">You: </span>
      {text}
    </p>
  )
}
