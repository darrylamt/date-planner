/**
 * The shape of a page while it is on its way: a bar and a table, which is
 * what most of them are. Shown by loading.tsx, and by AdminBody over the last
 * page from the moment of the click, so the two must look the same.
 */
export function Skeleton() {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="adm-bar">
        <div className="adm-skel h-[38px] w-[260px] max-w-full" />
        <div className="adm-skel hidden h-[38px] w-24 sm:block" />
        <div className="adm-skel ml-auto h-[38px] w-28" />
      </div>
      <div className="adm-list">
        {Array.from({ length: 9 }, (_, i) => (
          <div key={i} className="adm-row">
            <div className="adm-skel h-4 flex-1" style={{ maxWidth: `${54 - (i % 3) * 11}%` }} />
            <div className="adm-skel ml-auto h-4 w-20" />
            <div className="adm-skel h-4 w-14" />
          </div>
        ))}
      </div>
    </div>
  );
}
