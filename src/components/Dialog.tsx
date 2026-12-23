import './Dialog.css';

import { type FormEvent, type ReactNode, useId, useLayoutEffect, useRef } from 'react';

interface DialogProps {
  title: string;
  submitLabel: string;
  danger?: boolean;
  // By default the focus is on Cancel, so that Enter does not confirm by accident. Otherwise it is on the first field.
  focusCancel?: boolean;
  onSubmit: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

export function Dialog({
  title,
  submitLabel,
  danger = false,
  focusCancel = true,
  onSubmit,
  onCancel,
  children,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();

  // The dialog has to be closed before it leaves the page, otherwise the browser does not restore the focus.
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    if (focusCancel) cancelRef.current?.focus();
    return () => dialog?.close();
  }, [focusCancel]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSubmit();
  };

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <form onSubmit={submit}>
        <h2 id={titleId} className="dialog__title">
          {title}
        </h2>
        {children}
        <div className="dialog__buttons">
          <button ref={cancelRef} type="button" className="dialog__button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className={`dialog__button dialog__button--${danger ? 'danger' : 'primary'}`}>
            {submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
