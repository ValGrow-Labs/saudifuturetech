/**
 * Maps Central CMS articles (see ../central-cms.ts) to this site's ArticleDetail shape.
 * Server-side only. Returns [] / null when CENTRAL_CMS_API_URL is not set.
 */
import type { ArticleDetail, AuthorItem, CategoryItem } from '@/types';
import { EDITORIAL_CATEGORIES } from '@/lib/categories';
import { fetchCentralArticle, fetchCentralArticles, type CentralArticle } from '@/lib/central-cms';

// next/image and the CSP only allow these remote hosts; anything else uses a local photo.
const ALLOWED_IMAGE_HOSTS = new Set(['images.unsplash.com', 'res.cloudinary.com']);
const FALLBACK_IMAGE = '/photos/riyadh-skyline-night.jpg';

const CENTRAL_AUTHOR: AuthorItem = {
  id: 'central-desk',
  displayName: 'Saudi Future Tech Desk',
  slug: 'saudi-future-tech-desk',
  title: 'Newsroom',
  avatarUrl: '/logo.png',
};

function imageFor(url: string | null): string {
  if (!url) return FALLBACK_IMAGE;
  try {
    return ALLOWED_IMAGE_HOSTS.has(new URL(url).hostname) ? url : FALLBACK_IMAGE;
  } catch {
    return FALLBACK_IMAGE;
  }
}

function categoryFor(a: CentralArticle): CategoryItem {
  const found = EDITORIAL_CATEGORIES.find((c) => c.slug === a.category?.slug) ?? EDITORIAL_CATEGORIES[0];
  const { id, name, slug, description, color, displayOrder } = found;
  return { id, name, slug, description, color, displayOrder };
}

export function centralToArticleDetail(a: CentralArticle): ArticleDetail {
  const words = a.paragraphs.join(' ').split(/\s+/).filter(Boolean).length;
  return {
    id: `central-${a.id}`,
    title: a.title,
    slug: a.slug,
    excerpt: a.excerpt ?? a.paragraphs[0] ?? '',
    coverImageUrl: imageFor(a.featuredImage),
    coverImageAlt: a.imageAlt ?? a.title,
    readingTimeMinutes: Math.max(1, Math.round(words / 200)),
    publishedAt: a.publishedAt,
    updatedAt: a.updatedAt ?? undefined,
    category: categoryFor(a),
    author: a.author ? { ...CENTRAL_AUTHOR, displayName: a.author } : CENTRAL_AUTHOR,
    status: 'PUBLISHED',
    tags: a.tags.map((t) => t.name),
    sampleContent: false,
    seoTitle: a.seoTitle ?? undefined,
    seoDescription: a.metaDescription ?? undefined,
    sections: [{ paragraphs: a.paragraphs }],
  };
}

export async function getCentralArticles(): Promise<ArticleDetail[]> {
  return (await fetchCentralArticles()).map(centralToArticleDetail);
}

export async function getCentralArticleBySlug(slug: string): Promise<ArticleDetail | null> {
  const a = await fetchCentralArticle(slug);
  return a ? centralToArticleDetail(a) : null;
}
