/**
 * Public article readers that include Central CMS articles (see src/lib/cms/adapter.ts).
 *
 * Only the public pages use these. The admin reads Prisma directly and never sees CMS articles.
 * With CENTRAL_CMS_URL unset they return exactly what the site's own readers return.
 */
import { cache } from 'react';
import { ArticleDetail } from '@/types';
import { getCmsArticles, getCmsArticle, mergeArticles, type CmsArticleDetail } from '@/lib/cms/adapter';
import {
  getAllArticleSlugs,
  getAllPublishedArticles,
  getArticleBySlug,
  getArticlesByCategory,
} from './articles';

/**
 * CMS articles for the public lists, minus any whose slug the site already uses: the site's own
 * article wins, everywhere, since /article/<slug> shows the site's one.
 */
export async function getPublicCmsArticles(): Promise<ArticleDetail[]> {
  const cms = await getCmsArticles();
  if (cms.length === 0) return cms;
  const ownSlugs = new Set(await getAllArticleSlugs());
  return cms.filter((a) => !ownSlugs.has(a.slug));
}

/** Every public article: the site's published ones plus the CMS's, newest first. */
export async function getPublicArticles(): Promise<ArticleDetail[]> {
  const [own, cms] = await Promise.all([getAllPublishedArticles(), getPublicCmsArticles()]);
  return mergeArticles(own, cms);
}

/** A section's public articles: the site's own plus CMS articles filed under that section. */
export async function getPublicArticlesByCategory(categorySlug: string): Promise<ArticleDetail[]> {
  const [own, cms] = await Promise.all([getArticlesByCategory(categorySlug), getPublicCmsArticles()]);
  return mergeArticles(
    own,
    cms.filter((a) => a.category.slug === categorySlug)
  );
}

/**
 * The article for /article/<slug>: the site's own first, then the CMS's. Cached per request so the
 * page and its metadata share one lookup (and one wait, at most 3 s, when the CMS is down).
 */
export const getPublicArticleBySlug = cache(
  async (slug: string): Promise<ArticleDetail | CmsArticleDetail | null> => {
    const own = await getArticleBySlug(slug);
    if (own) return own;
    return getCmsArticle(slug);
  }
);
