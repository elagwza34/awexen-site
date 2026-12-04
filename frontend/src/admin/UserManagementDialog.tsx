import { useEffect, useId, useRef, type ReactNode } from "react";
import "./crm/crm.css";

type Props = {
  title: string;
  closeLabel: string;
  busy: boolean;
  onClose: () => void;
  children: ReactNode;
};

export default function UserManagementDialog({ title, closeLabel, busy, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog ref={ref} aria-labelledby={id} className="crm-dialog" onCancel={(event) => {
      event.preventDefault();
      if (!busy) onClose();
    }}>
      <div className="space-y-4 p-4 sm:p-6">
        <header className="flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold" id={id}>{title}</h3>
          <button type="button" disabled={busy} onClick={onClose} className="admin-button-secondary">{closeLabel}</button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
