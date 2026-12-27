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
