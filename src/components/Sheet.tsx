import type { FormEvent, ReactNode } from 'react';

/** A dimmed overlay with a centered panel. Tapping outside cancels. */
export function Sheet({
  title,
  onCancel,
  onSubmit,
  children,
  wide,
}: {
  title: string;
  onCancel: () => void;
  onSubmit?: (e: FormEvent) => void;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="overlay" onClick={onCancel}>
      <form
        className={`sheet ${wide ? 'sheet-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit?.(e);
        }}
      >
        <h2>{title}</h2>
        {children}
      </form>
    </div>
  );
}

export function ConfirmSheet({
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Sheet title={title} onCancel={onCancel} onSubmit={onConfirm}>
      <p>{message}</p>
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-danger" autoFocus>
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}

/** A sheet with one text field, used for naming and renaming programs. */
export function NameSheet({
  title,
  label,
  initial = '',
  placeholder,
  onSave,
  onCancel,
}: {
  title: string;
  label: string;
  initial?: string;
  placeholder?: string;
  onSave: (name: string) => Promise<void>;
  onCancel: () => void;
}) {
  return (
    <Sheet
      title={title}
      onCancel={onCancel}
      onSubmit={async (e) => {
        const input = (e.currentTarget as HTMLFormElement).elements.namedItem('name') as HTMLInputElement;
        if (input.value.trim()) await onSave(input.value);
      }}
    >
      <label className="field">
        <span>{label}</span>
        <input name="name" autoFocus defaultValue={initial} placeholder={placeholder} autoComplete="off" required />
      </label>
      <div className="sheet-actions">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary">
          Save
        </button>
      </div>
    </Sheet>
  );
}
