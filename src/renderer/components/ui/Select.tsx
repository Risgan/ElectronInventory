import { forwardRef, useId, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  helperText?: string;
  options?: SelectOption[];
  placeholder?: string;
  containerClassName?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  {
    id,
    label,
    error,
    helperText,
    options,
    placeholder,
    required,
    disabled,
    containerClassName = '',
    className = '',
    children,
    ...rest
  },
  ref
) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const messageId = `${selectId}-message`;
  const hasError = Boolean(error);

  return (
    <div className={['flex flex-col', containerClassName].filter(Boolean).join(' ')}>
      {label ? (
        <label
          htmlFor={selectId}
          className="mb-1 text-xs font-medium text-slate-700 select-none"
        >
          {label}
          {required ? <span className="ml-0.5 text-red-600">*</span> : null}
        </label>
      ) : null}

      <div className="relative">
        <select
          ref={ref}
          id={selectId}
          required={required}
          disabled={disabled}
          aria-invalid={hasError || undefined}
          aria-describedby={error || helperText ? messageId : undefined}
          className={[
            'h-9 w-full appearance-none rounded-md border pl-3 pr-8 text-sm text-slate-900',
            'outline-none transition-colors duration-150',
            disabled
              ? 'bg-slate-100 text-slate-600 border-slate-200 cursor-not-allowed'
              : hasError
                ? 'bg-white border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/20'
                : 'bg-white border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20',
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          {...rest}
        >
          {placeholder ? (
            <option value="" disabled={required}>
              {placeholder}
            </option>
          ) : null}
          {options
            ? options.map((opt) => (
                <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                  {opt.label}
                </option>
              ))
            : children}
        </select>

        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
        />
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
