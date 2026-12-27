/**
 * Save, always in reach: a bar that stays at the foot of the screen for as
 * long as the form it belongs to is on it. A form of forty fields has no one
 * right place for its button.
 */
export function SaveBar({ children, error, note }: { children: React.ReactNode; error?: string | null; note?: React.ReactNode }) {
  return (
    <div className="adm-save">
      <div className="min-w-0 flex-1 text-[13.5px]" role={error ? "alert" : undefined}>
        {error ? <span className="font-semibold text-staletext">{error}</span> : note ? <span className="text-mutedbrown">{note}</span> : null}
      </div>
      <div className="flex flex-wrap justify-end gap-2">{children}</div>
    </div>
  );
}
