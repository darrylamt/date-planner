import Link from "next/link";
import { postDay, postSky, titleParts, type PostCard } from "@/lib/posts";
import { Pic } from "./Pic";

type Card = PostCard & { pic: string | null };

/** Posts, each in the sky of its own hour: cafés in the morning's, dinner in the evening's. With `lead`, the first one is large. */
export function PostCards({ posts, lead = false }: { posts: Card[]; lead?: boolean }) {
  return (
    <ul className={`s-posts${lead ? " s-posts-lead" : ""}`}>
      {posts.map((p, i) => {
        const [main, rest] = titleParts(p.title);
        const big = lead && i === 0;
        return (
          <li key={p.slug}>
            <Link href={`/blog/${p.slug}`} prefetch={false} className={`s-post s-sky s-sky-${postSky(p.kind)}`}>
              {p.pic ? <Pic src={p.pic} alt="" sizes={big ? "(min-width: 1000px) 680px, 100vw" : "(min-width: 1000px) 380px, (min-width: 660px) 50vw, 100vw"} priority={big} /> : null}
              <div>
                <h2 className="s-poster">
                  {main}
                  <span className="s-vh">: </span>
                  {rest ? <small>{rest}</small> : null}
                </h2>
                <time dateTime={p.at.slice(0, 10)}>{postDay(p.at, false)}</time>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
