/**
 * Central CMS articles for Saudi Future Tech.
 *
 * Reads this site's published articles from the Central CMS (through ./cms-client.ts) and maps them
 * to the site's own ArticleDetail shape, so the public pages can list and show them next to the
 * site's own articles. The admin never reads from here.
 *
 * Server code only. This file has no `@/` imports and no framework imports so that `node --test`
 * can load it (tests/cms.test.mjs); the Next.js glue lives in src/lib/data/cms.ts.
 *
 * CENTRAL_CMS_URL (server-only) turns it on; unset means off and the site behaves as before.
 */
import {
  createCmsClient,
  blocksToText,
  inlinesToText,
  type CmsArticle,
  type CmsBlock,
  type CmsFetch,
} from './cms-client.ts';
import type { ArticleDetail, ArticleSection, AuthorItem, CategoryItem } from '../../types';

/** This website's slug in the Central CMS. */
export const CMS_SITE = 'saudi-future-tech';

/** Ids of CMS articles start with this, so they can be told apart from the site's own. */
export const CMS_ID_PREFIX = 'cms-';

/** How many CMS articles the lists take. */
const LIST_LIMIT = 50;

/**
 * The site sections CMS articles are filed under. Copies of the matching entries in
 * src/lib/categories.ts (which also seeds the database); tests/cms.test.mjs checks they match.
 */
const SECTIONS: Record<string, CategoryItem> = {
  'ai-deep-tech': {
    id: 'cat-ai',
    name: 'AI & Deep Tech',
    slug: 'ai-deep-tech',
    description: 'Arabic language models, national compute, robotics, and the companies and labs building them.',
    color: '#F4C542',
    displayOrder: 1,
  },
  'smart-cities-infra': {
    id: 'cat-smartcities',
    name: 'Smart Cities & Infra',
    slug: 'smart-cities-infra',
    description: 'NEOM, Red Sea Global, ROSHN and the networks, sensors and software inside new cities.',
    color: '#D49A3D',
    displayOrder: 4,
  },
  fintech: {
    id: 'cat-fintech',
    name: 'FinTech',
    slug: 'fintech',
    description: 'Payments, open banking, the SAMA sandbox, and who is funding Saudi fintech.',
    color: '#2EBFA5',
    displayOrder: 5,
  },
};

/** CMS category slug → this site's section slug. */
export const CMS_CATEGORY_MAP: Record<string, string> = {
  'ai-deep-tech': 'ai-deep-tech',
  // Funding rounds, exchanges, investors: the site files venture money under FinTech.
  'startups-investment': 'fintech',
  // Giga-projects (NEOM, Red Sea, ROSHN) and the build-out around them.
  'vision-2030': 'smart-cities-infra',
};

/** The section for a CMS article with no category, or one this site doesn't know. */
export const DEFAULT_SECTION_SLUG = 'ai-deep-tech';

export function mapCmsCategory(cmsSlug: string | null | undefined): CategoryItem {
  const slug = (cmsSlug && CMS_CATEGORY_MAP[cmsSlug]) || DEFAULT_SECTION_SLUG;
  return { ...(SECTIONS[slug] ?? SECTIONS[DEFAULT_SECTION_SLUG]) };
}

// ---------------------------------------------------------------------------------------------
// Images

/** Image hosts next.config.ts allows (CSP img-src and images.remotePatterns). */
const IMAGE_HOSTS = ['images.unsplash.com', 'res.cloudinary.com'];

function originOf(value: string | undefined): string | null {
  if (!value || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}

/**
 * The image link when the site may show it, otherwise null. The site allows https images from
 * IMAGE_HOSTS, plus the optional CENTRAL_CMS_MEDIA_ORIGIN that next.config.ts adds at build time.
 */
export function allowedImageUrl(url: string | null | undefined, mediaOrigin?: string): string | null {
  if (!url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol === 'https:' && IMAGE_HOSTS.includes(parsed.hostname)) return url;
  const extra = originOf(mediaOrigin);
  return extra && parsed.origin === extra ? url : null;
}

// ---------------------------------------------------------------------------------------------
// CmsArticle → ArticleDetail

/** A CMS article on its page: the site's article shape plus the body as blocks. */
export interface CmsArticleDetail extends ArticleDetail {
  cms: { blocks: CmsBlock[]; source: CmsArticle['source'] };
}

export interface CmsSection {
  heading?: string;
  blocks: CmsBlock[];
}

/** Splits a body at each h2, like the site's own sections. The h2 becomes the section's heading. */
export function groupBlocksBySection(blocks: CmsBlock[]): CmsSection[] {
  const groups: CmsSection[] = [];
  for (const block of blocks) {
    if (block.type === 'h2') {
      groups.push({ heading: inlinesToText(block.inlines), blocks: [] });
      continue;
    }
    if (groups.length === 0) groups.push({ blocks: [] });
    groups[groups.length - 1].blocks.push(block);
  }
  return groups;
}

/** The body as the site's plain-text sections (used where the site reads text, not for rendering). */
function blocksToSections(blocks: CmsBlock[]): ArticleSection[] {
  return groupBlocksBySection(blocks).map((group) => {
    const section: ArticleSection = { paragraphs: blocksToText(group.blocks) };
    if (group.heading !== undefined) section.heading = group.heading;
    return section;
  });
}

function cmsAuthor(name: string): AuthorItem {
  // No profile page, avatar or role: pages must not link a CMS byline to /author/<slug>.
  return { id: `${CMS_ID_PREFIX}author`, displayName: name, slug: '', title: '', avatarUrl: '' };
}

export interface MapOptions {
  /** CENTRAL_CMS_MEDIA_ORIGIN: one more image origin the site allows. */
  mediaOrigin?: string;
}

/** For lists: everything but the body (sections are empty and there are no blocks). */
export function toArticleListItem(article: CmsArticle, options: MapOptions = {}): ArticleDetail {
  const cover = allowedImageUrl(article.imageUrl, options.mediaOrigin);
  const updated =
    article.updatedAt && Date.parse(article.updatedAt) > Date.parse(article.publishedAt) ? article.updatedAt : undefined;
  return {
    id: `${CMS_ID_PREFIX}${article.id}`,
    title: article.title,
    slug: article.slug,
    excerpt: article.excerpt,
    coverImageUrl: cover ?? '',
    coverImageAlt: cover ? article.imageAlt || article.title : '',
    readingTimeMinutes: article.readMinutes,
    publishedAt: article.publishedAt,
    updatedAt: updated,
    category: mapCmsCategory(article.category?.slug),
    author: cmsAuthor(article.author),
    status: 'PUBLISHED',
    isFeatured: false,
    isTrending: false,
    isEditorsPick: false,
    tags: [...article.tags],
    sampleContent: false,
    seoTitle: article.seoTitle,
    seoDescription: article.metaDescription,
    sections: [],
  };
}

/** For the article page: the list item plus the body, as text sections and as blocks. */
export function toArticleDetail(article: CmsArticle, options: MapOptions = {}): CmsArticleDetail {
  return {
    ...toArticleListItem(article, options),
    sections: blocksToSections(article.blocks),
    cms: { blocks: article.blocks, source: article.source },
  };
}

export function isCmsArticle(article: { id: string }): boolean {
  return article.id.startsWith(CMS_ID_PREFIX);
}

// ---------------------------------------------------------------------------------------------
// Lists

type Dated = { id: string; slug: string; publishedAt: string };

function time(article: Dated): number {
  const t = Date.parse(article.publishedAt);
  return Number.isFinite(t) ? t : 0;
}

/**
 * The site's list with the CMS articles merged in, newest first. The site's own articles keep
 * their order; a CMS article whose slug the site already has is dropped (the site's wins).
 * With no CMS articles the site's list comes back as is.
 */
export function mergeArticles<T extends Dated>(own: T[], cms: T[]): T[] {
  if (cms.length === 0) return own;
  const seen = new Set(own.map((a) => a.slug));
  const extra: T[] = [];
  for (const article of cms) {
    if (seen.has(article.slug)) continue;
    seen.add(article.slug);
    extra.push(article);
  }
  extra.sort((a, b) => time(b) - time(a));

  const out: T[] = [];
  let i = 0;
  for (const article of own) {
    while (i < extra.length && time(extra[i]) > time(article)) out.push(extra[i++]);
    out.push(article);
  }
  while (i < extra.length) out.push(extra[i++]);
  return out;
}

/**
 * Keeps a page's lead slot (big picture, top of the page) for the site's own article: when a CMS
 * article would lead and the list has one of the site's own, that one moves to the front.
 */
export function promoteOwnLead<T extends { id: string }>(list: T[]): T[] {
  if (list.length === 0 || !isCmsArticle(list[0])) return list;
  const index = list.findIndex((a) => !isCmsArticle(a));
  if (index < 0) return list;
  return [list[index], ...list.slice(0, index), ...list.slice(index + 1)];
}

// ---------------------------------------------------------------------------------------------
// Reading from the CMS

export interface CmsSourceOptions {
  /** CENTRAL_CMS_URL. Empty or missing turns the source off. */
  baseUrl: string | undefined;
  /** CENTRAL_CMS_MEDIA_ORIGIN. */
  mediaOrigin?: string;
  fetchImpl?: CmsFetch;
  log?: (message: string) => void;
}

export interface CmsSource {
  enabled: boolean;
  /** Published CMS articles for lists, newest first. [] when off or the CMS can't be reached. */
  listArticles(): Promise<ArticleDetail[]>;
  /** One CMS article with its body, or null. */
  getArticle(slug: string): Promise<CmsArticleDetail | null>;
}

export function createCmsSource(options: CmsSourceOptions): CmsSource {
  const client = createCmsClient({
    baseUrl: options.baseUrl,
    site: CMS_SITE,
    fetchImpl: options.fetchImpl,
    // Next.js: let the data cache keep a response for at most 60 seconds, like the pages (ISR 60).
    fetchInit: { next: { revalidate: 60 } },
    log: options.log,
  });
  const map = { mediaOrigin: options.mediaOrigin };
  return {
    enabled: client.enabled,
    async listArticles() {
      const articles = await client.listArticles(LIST_LIMIT);
      return articles.map((a) => toArticleListItem(a, map));
    },
    async getArticle(slug) {
      const article = await client.getArticle(slug);
      return article ? toArticleDetail(article, map) : null;
    },
  };
}

let shared: { key: string; source: CmsSource } | null = null;

/** One source per server process, made from the environment when first needed. */
function sharedSource(): CmsSource {
  const baseUrl = process.env.CENTRAL_CMS_URL;
  const mediaOrigin = process.env.CENTRAL_CMS_MEDIA_ORIGIN;
  const key = `${baseUrl ?? ''}\n${mediaOrigin ?? ''}`;
  if (!shared || shared.key !== key) shared = { key, source: createCmsSource({ baseUrl, mediaOrigin }) };
  return shared.source;
}

/** Published CMS articles for this site's lists (no body). [] when CENTRAL_CMS_URL is unset. */
export function getCmsArticles(): Promise<ArticleDetail[]> {
  return sharedSource().listArticles();
}

/** One CMS article with its body, or null. null when CENTRAL_CMS_URL is unset. */
export function getCmsArticle(slug: string): Promise<CmsArticleDetail | null> {
  return sharedSource().getArticle(slug);
}
