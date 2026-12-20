import type { ComponentProps } from 'react'
import './InteriorButton.css'

type InteriorLinkProps = ComponentProps<'a'> & { href: string; dark?: boolean }

export function InteriorLink({ dark, className, ...props }: InteriorLinkProps) {
  const classes = ['interior-button button-feedback', dark && 'interior-button-dark button-feedback-dark', className].filter(Boolean).join(' ')
  return <a {...props} className={classes} />
}
