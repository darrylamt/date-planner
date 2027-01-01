import { unstable_cache } from "next/cache";
import { listFacts } from "./listFacts";
import { listedMenus } from "./menuPage";
import { listPosts } from "./posts";
import { createCatalogClient } from "./supabase/server";

/*
 * The two answers that take the whole menu table to work out, each kept for
 * twelve hours and shared by every server and every page that asks. The table
 * is a couple of megabytes and the database's free plan is counted in what
 * leaves it (owner, 9 Nov 2026): the menus page, the sitemap and llms.txt each
 * read it for themselves, on every deployment. A read that fails throws, so a
 * bad minute is never kept as the answer.
 *
 * Apart from what works them out, because scripts use that and have no cache.
 */
const HALF_A_DAY = 12 * 3600;

/** What each place costs a head and what it serves (listFacts.ts). A menu added this morning is on the list by tonight. */
export const placeFacts = unstable_cache(() => listFacts(createCatalogClient()), ["venue-list-facts-2"], { revalidate: HALF_A_DAY });

/** Every place whose menu is worth a page (menuPage.ts). */
export const menuList = unstable_cache(() => listedMenus(createCatalogClient()), ["listed-menus-1"], { revalidate: HALF_A_DAY });

/** The blog's list, for its front page and the foot of every post. The daily job says when there is a new one (api/cron/blog). */
export const POSTS = "posts";
export const postList = unstable_cache(() => listPosts(createCatalogClient()), ["post-list-1"], { revalidate: 3600, tags: [POSTS] });

/**
 * For a page made ahead of time. A read that fails while the page is being
 * remade throws, and the page goes on saying what it said before; an empty
 * list would have stood in its place for a day. Only while the site is being
 * built is there nothing to go back to, and a page with less on it beats no
 * site.
 */
export const forPage = <T, E>(read: Promise<T>, empty: E): Promise<T | E> =>
  read.catch((e) => {
    if (process.env.NEXT_PHASE !== "phase-production-build") throw e;
    console.error("a page made ahead of time could not read what it says", e);
    return empty;
  });

export const menusForPage = () => forPage(menuList(), []);
