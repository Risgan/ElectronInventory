import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  helperText?: string;
  leftIcon?: ReactNode;
  rightElement?: ReactNode;
  containerClassName?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  {
    id,
    label,
    error,
    helperText,
    leftIcon,
    rightElement,
    required,
    readOnly,
    disabled,
    containerClassName = '',
    className = '',
    ...rest
  },
  ref
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const messageId = `${inputId}-message`;
  const hasError = Boolean(error);

  return (
    <div className={['flex flex-col', containerClassName].filter(Boolean).join(' ')}>
      {label ? (
        <label
          htmlFor={inputId}
          className="mb-1 text-xs font-medium text-slate-700 select-none"
        >
          {label}
          {required ? <span className="ml-0.5 text-red-600">*</span> : null}
        </label>
      ) : null}

      <div className="relative flex items-center">
        {leftIcon ? (
          <span className="pointer-events-none absolute left-2.5 text-slate-400 flex items-center">
            {leftIcon}
          </span>
        ) : null}

        <input
          ref={ref}
          id={inputId}
          required={required}
          readOnly={readOnly}
          disabled={disabled}
          aria-invalid={hasError || undefined}
          aria-describedby={error || helperText ? messageId : undefined}
          className={[
            'h-9 w-full rounded-md border text-sm text-slate-900 placeholder:text-slate-400',
            'outline-none transition-colors duration-150',
            leftIcon ? 'pl-8' : 'px-3',
            rightElement ? 'pr-9' : leftIcon ? 'pr-3' : '',
            readOnly || disabled
              ? 'bg-slate-100 text-slate-600 border-slate-200 cursor-not-allowed'
              : hasError
                ? 'bg-white border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/20'
                : 'bg-white border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20',
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          {...rest}
        />

        {rightElement ? (
          <span className="absolute right-2 flex items-center">{rightElement}</span>
        ) : null}
      </div>

      {error ? (
        <p id={messageId} role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      ) : helperText ? (
        <p id={messageId} className="mt-1 text-xs text-slate-500">
          {helperText}
        </p>
      ) : null}
    </div>
  );
});
