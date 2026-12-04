import type { ButtonHTMLAttributes } from 'react'
import { cn } from './utils'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'outline'
}

export function Button({ className, variant = 'default', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn('button', variant === 'outline' ? 'button--outline' : 'button--primary', className)}
      {...props}
    />
  )
}
