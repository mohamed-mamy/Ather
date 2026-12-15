import { forwardRef } from 'react';

export const FormField = forwardRef(function FormField(
  {
    id,
    name,
    label,
    type = 'text',
    value,
    onChange,
    error,
    hint,
    autoComplete,
    required = false,
    disabled = false,
    readOnly = false,
    placeholder,
    dir,
    trailingAction,
    labelAction,
    className = '',
  },
  ref
) {
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;

  const labelElement = (
    <label
      htmlFor={id}
      className="block text-sm font-medium text-[#142326]"
    >
      {label}
      {required ? (
        <span className="ms-1 text-[#b3322c]" aria-hidden="true">
          *
        </span>
      ) : null}
    </label>
  );

  return (
    <div className={`space-y-1.5 ${className}`}>
      {labelAction ? (
        <div className="ath-label-row">
          {labelElement}
          {labelAction}
        </div>
      ) : labelElement}

      <div className="relative">
        <input
          ref={ref}
          id={id}
          name={name}
          type={type}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          required={required}
          disabled={disabled}
          readOnly={readOnly}
          placeholder={placeholder}
          dir={dir}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={[
            'block w-full rounded-lg border px-3.5 py-2.5 text-sm text-[#142326] transition-colors',
            trailingAction ? 'pe-12' : '',
            'placeholder:text-[#5f7174]',
            readOnly || disabled
              ? 'cursor-not-allowed border-[#e2dfd6] bg-[#eeece4] text-[#44575a]'
              : 'bg-white',
            error
              ? 'border-[#b3322c] focus:border-[#b3322c]'
              : 'border-[#c9c4b8] hover:border-[#8f8a7d] focus:border-[#0d5c57]',
          ].join(' ')}
        />
        {trailingAction ? (
          <span className="absolute inset-y-0 end-3 flex items-center">{trailingAction}</span>
        ) : null}
      </div>

      {hint && !error ? (
        <p id={hintId} className="text-xs text-[#44575a]">
          {hint}
        </p>
      ) : null}

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-[#b3322c]">
          {error}
        </p>
      ) : null}
    </div>
  );
});
