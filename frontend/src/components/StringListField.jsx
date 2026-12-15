import { Plus, Trash2 } from 'lucide-react';

export function StringListField({
  idPrefix,
  label,
  items,
  onChange,
  addLabel,
  removeLabel,
  itemPlaceholder,
  required = false,
  disabled = false,
  error,
  hint,
  minItems = 0,
  multiline = false,
  labelAction,
  className = '',
}) {
  function handleItemChange(index, nextValue) {
    const next = [...items];
    next[index] = nextValue;
    onChange(next);
  }

  function handleAdd() {
    onChange([...items, '']);
  }

  function handleRemove(index) {
    if (items.length <= minItems) return;
    onChange(items.filter((_, idx) => idx !== index));
  }

  const errorId = `${idPrefix}-error`;
  const hintId = `${idPrefix}-hint`;

  return (
    <fieldset className={`space-y-2.5 ${className}`} disabled={disabled}>
      <div className="flex items-center justify-between gap-2">
        <legend className="text-sm font-medium text-[#142326]">
          {label}
          {required ? (
            <span className="ms-1 text-[#b3322c]" aria-hidden="true">
              *
            </span>
          ) : null}
        </legend>

        <span className="ath-label-actions">
        {labelAction}
        <button
          type="button"
          onClick={handleAdd}
          disabled={disabled}
          className="inline-flex items-center gap-1 rounded-lg border border-[#c9c4b8] bg-[#f6f5f0] px-2.5 py-1 text-xs font-semibold text-[#0d5c57] hover:border-[#0d5c57] hover:bg-[#e6f2f0] disabled:opacity-60"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{addLabel}</span>
        </button>
        </span>
      </div>

      {hint && !error ? (
        <p id={hintId} className="text-xs text-[#44575a]">
          {hint}
        </p>
      ) : null}

      {items.length > 0 ? (
        <div className="space-y-2">
          {items.map((item, index) => (
            <div key={`${idPrefix}-${index}`} className="flex items-center gap-2">
              {multiline ? (
                <textarea
                  id={`${idPrefix}-${index}`}
                  rows={3}
                  value={item}
                  onChange={(e) => handleItemChange(index, e.target.value)}
                  placeholder={itemPlaceholder}
                  aria-label={`${label} ${index + 1}`}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? errorId : hint ? hintId : undefined}
                  className={[
                    'block w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-[#142326] transition-colors',
                    'placeholder:text-[#5f7174] disabled:cursor-not-allowed disabled:bg-[#eeece4]',
                    error
                      ? 'border-[#b3322c] focus:border-[#b3322c]'
                      : 'border-[#c9c4b8] hover:border-[#8f8a7d] focus:border-[#0d5c57]',
                  ].join(' ')}
                />
              ) : (
                <input
                  id={`${idPrefix}-${index}`}
                  type="text"
                  value={item}
                  onChange={(e) => handleItemChange(index, e.target.value)}
                  placeholder={itemPlaceholder}
                  aria-label={`${label} ${index + 1}`}
                  aria-invalid={Boolean(error)}
                  aria-describedby={error ? errorId : hint ? hintId : undefined}
                  className={[
                    'block w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-[#142326] transition-colors',
                    'placeholder:text-[#5f7174] disabled:cursor-not-allowed disabled:bg-[#eeece4]',
                    error
                      ? 'border-[#b3322c] focus:border-[#b3322c]'
                      : 'border-[#c9c4b8] hover:border-[#8f8a7d] focus:border-[#0d5c57]',
                  ].join(' ')}
                />
              )}

              {items.length > minItems ? (
                <button
                  type="button"
                  onClick={() => handleRemove(index)}
                  aria-label={`${removeLabel} ${index + 1}`}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#e2dfd6] bg-white text-[#5f7174] hover:border-[#e8b8b5] hover:bg-[#fdeceb] hover:text-[#b3322c]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}

      {error ? (
        <p id={errorId} role="alert" className="text-xs font-medium text-[#b3322c]">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}
