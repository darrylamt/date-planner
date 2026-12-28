/** Looking a place up from anywhere on the site: a plain form, so it works before (and without) any script. /menus reads ?q=. */
export function MenuSearch({ id = "q" }: { id?: string }) {
  return (
    <form action="/menus" className="s-search" role="search">
      <label htmlFor={id} className="s-vh">
        A place or an area
      </label>
      <input id={id} name="q" type="search" className="s-input" placeholder="Place or dish" autoComplete="off" enterKeyHint="search" />
      <button className="s-btn">Look it up</button>
    </form>
  );
}
