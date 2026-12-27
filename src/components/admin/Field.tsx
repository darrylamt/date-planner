import { cloneElement, isValidElement, useId, type ReactElement, type ReactNode } from "react";
import { Help } from "./Help";

/**
 * A name and its box, and a "?" on the few that need explaining. The name is
 * tied to the box when there is only one, so pressing it puts you in it.
 */
export function Field({ label, help, children, wide }: { label: string; help?: ReactNode; children: ReactNode; wide?: boolean }) {
  const id = useId();
  const box = isValidElement(children) && typeof children.type === "string" && ["input", "select", "textarea"].includes(children.type) ? (children as ReactElement<{ id?: string }>) : null;
  return (
    <div className={`flex min-w-0 flex-col ${wide ? "md:col-span-2" : ""}`}>
      {label ? (
        <div className="mb-[5px] flex items-center gap-1.5">
          <label htmlFor={box ? id : undefined} className="flbl !mb-0">
            {label}
          </label>
          {help ? (
            <Help about={label} small>
              {help}
            </Help>
          ) : null}
        </div>
      ) : null}
      {box ? cloneElement(box, { id }) : children}
    </div>
  );
}

/** Fields that belong together, under a name. */
export function FieldGroup({ title, help, children, end }: { title?: string; help?: ReactNode; children: ReactNode; end?: ReactNode }) {
  return (
    <section className="adm-group">
      {title || end ? (
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
          {title ? (
            <div className="flex items-center gap-2">
              <h2 className="adm-section-title">{title}</h2>
              {help ? (
                <Help about={title} small>
                  {help}
                </Help>
              ) : null}
            </div>
          ) : (
            <span />
          )}
          {end}
        </div>
      ) : null}
      <div className="grid gap-x-5 gap-y-4 md:grid-cols-2">{children}</div>
    </section>
  );
}

/** A box to tick, the height of the fields beside it. */
export function Tick({ checked, onChange, children }: { checked: boolean; onChange: (on: boolean) => void; children: ReactNode }) {
  return (
    <label className="flex min-h-[38px] w-fit cursor-pointer items-center gap-2.5 text-[14px]">
      <input type="checkbox" className="h-[17px] w-[17px]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {children}
    </label>
  );
}

/** Any of a few, pressed on and off. */
export function Choices({ options, on, onToggle }: { options: { id: string; label: string }[]; on: string[]; onToggle: (id: string) => void }) {
  return (
    <div className="adm-pills">
      {options.map((o) => (
        <button key={o.id} type="button" className="adm-pill" aria-pressed={on.includes(o.id)} onClick={() => onToggle(o.id)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
