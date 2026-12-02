export function AppMark({ className = '' }: { className?: string }) {
  return (
    <span className={`app-mark ${className}`} aria-hidden="true">
      <span />
      <span />
      <span />
      <span />
    </span>
  )
}
