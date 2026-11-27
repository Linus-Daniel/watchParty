import type { ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger';
}

export default function Button({ children, className = '', variant = 'primary', ...props }: ButtonProps) {
  return <button className={`btn ${variant} ${className}`} {...props}>{children}</button>;
}
