import Link from "next/link";

/** Where the facts on a page come from and where to find more, folded away for whoever is looking something up. */
export function WhereToLook({ sources }: { sources: { name: string; href?: string; note: string }[] }) {
  return (
    <details className="adm-fold mt-6">
      <summary className="!-ml-2.5">Where to look things up</summary>
      <ul>
        {sources.map((s) => (
          <li key={s.name}>
            {s.href ? (
              s.href.startsWith("/") ? (
                <Link href={s.href} prefetch={false} className="font-semibold text-flame">
                  {s.name}
                </Link>
              ) : (
                <a href={s.href} target="_blank" rel="noreferrer" className="font-semibold text-flame">
                  {s.name}
                </a>
              )
            ) : (
              <b>{s.name}</b>
            )}
            . {s.note}
          </li>
        ))}
      </ul>
    </details>
  );
}
