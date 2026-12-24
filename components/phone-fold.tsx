"use client";

import { ChevronDown, Plus } from "lucide-react";
import { useId, useState, type ReactNode } from "react";

/**
 * Bagian opsional yang dilipat di layar kecil. Di layar lebar tombolnya
 * disembunyikan lewat CSS dan isinya selalu tampil.
 */
export function PhoneFold({
  label,
  hint,
  closeLabel,
  filled,
  forceOpen = false,
  children,
}: {
  label: string;
  hint?: string;
  closeLabel: string;
  /** Sudah ada isinya (misalnya dari draf), jadi langsung dibuka. */
  filled: boolean;
  /** Selalu dibuka tanpa tombol, misalnya saat ada kolom yang salah. */
  forceOpen?: boolean;
  children: ReactNode;
}) {
  const id = useId();
  const [choice, setChoice] = useState<boolean | null>(null);
  const open = forceOpen || (choice ?? filled);
  const Icon = open ? ChevronDown : Plus;
  return (
    <div className="phone-fold" data-open={open}>
      {!forceOpen && (
        <button
          type="button"
          className="quiet phone-fold-toggle"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setChoice(!open)}
        >
          <span>
            <strong>{open ? closeLabel : label}</strong>
            {!open && hint && <small>{hint}</small>}
          </span>
          <Icon size={18} strokeWidth={2.2} aria-hidden="true" />
        </button>
      )}
      <div id={id} className="phone-fold-body">
        {children}
      </div>
    </div>
  );
}
