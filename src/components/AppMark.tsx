export function AppMark({ className = '' }: { className?: string }) {
  return (
    <img
      className={`app-mark ${className}`}
      src={`${import.meta.env.BASE_URL}icons/icon.svg`}
      alt=""
      aria-hidden="true"
      draggable="false"
    />
  )
}
