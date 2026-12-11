// Tests for the Central CMS adapter (src/lib/cms/adapter.ts).
// Run with: npm test  (node --test, no database or network needed)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CMS_SITE,
  CMS_CATEGORY_MAP,
  DEFAULT_SECTION_SLUG,
  createCmsSource,
  getCmsArticles,
  getCmsArticle,
  toArticleDetail,
  toArticleListItem,
  mapCmsCategory,
  allowedImageUrl,
  mergeArticles,
  promoteOwnLead,
  isCmsArticle,
  groupBlocksBySection,
} from "../src/lib/cms/adapter.ts";

/** A CmsArticle as the client returns it. */
function cmsArticle(over = {}) {
  return {
    id: "9e05391d-82b8-43cd-8a08-2fb016799de3",
    slug: "bybit-eyes-saudi-arabia",
    title: "Bybit eyes Saudi Arabia but awaits crypto rules",
    excerpt: "Bybit's chief executive said the exchange is interested in Saudi Arabia.",
    blocks: [
      { type: "p", inlines: [{ text: "Bybit is interested in " }, { text: "Saudi Arabia", bold: true }, { text: "." }] },
      { type: "p", inlines: [{ text: "Second paragraph." }] },
      { type: "h2", inlines: [{ text: "Regulatory hurdle" }] },
      { type: "p", inlines: [{ text: "There is no framework." }] },
      { type: "ul", items: [[{ text: "one" }], [{ text: "two" }]] },
      { type: "quote", inlines: [{ text: "We have to wait." }] },
      { type: "h2", inlines: [{ text: "AI risks" }] },
      { type: "h3", inlines: [{ text: "Quantum" }] },
      {
        type: "p",
        inlines: [{ text: "Source: " }, { text: "The National", href: "https://www.thenationalnews.com/x" }],
      },
    ],
    author: "Saudi Future Tech Staff",
    publishedAt: "2026-12-11T13:48:18.506Z",
    updatedAt: null,
    category: { slug: "startups-investment", name: "Startups & Investment" },
    tags: ["Crypto"],
    imageUrl: null,
    imageAlt: null,
    seoTitle: "Bybit Eyes Saudi Arabia",
    metaDescription: "Bybit CEO says the exchange wants to explore Saudi Arabia.",
    readMinutes: 3,
    source: { name: "The National", url: "https://www.thenationalnews.com/x" },
    ...over,
  };
}

/** One article as the CMS public API returns it. */
function apiArticle(over = {}) {
  return {
    id: "9e05391d-82b8-43cd-8a08-2fb016799de3",
    title: "Bybit eyes Saudi Arabia but awaits crypto rules",
    slug: "bybit-eyes-saudi-arabia",
    excerpt: "Bybit's chief executive said the exchange is interested in Saudi Arabia.",
    content: "<p>Bybit is interested.</p><h2>Regulatory hurdle</h2><p>No framework.</p>",
    featured_image: null,
    image_alt: null,
    author: "Saudi Future Tech Staff",
    seo_title: "Bybit Eyes Saudi Arabia",
    meta_description: "Bybit CEO says the exchange wants to explore Saudi Arabia.",
    published_at: "2026-12-11T13:48:18.506676+00:00",
    updated_at: "2026-12-11T12:20:21.541125+00:00",
    category: { id: "c1", name: "Startups & Investment", slug: "startups-investment" },
    tags: [],
    ...over,
  };
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function fakeFetch(respond) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url: String(url), init });
    return respond(String(url), init);
  };
  return { fn, calls };
}

/** A site article, shaped like ArticleDetail (only what the helpers look at matters). */
function own(slug, publishedAt, over = {}) {
  return { id: `own-${slug}`, slug, publishedAt, title: slug, coverImageUrl: "https://images.unsplash.com/x", ...over };
}

// ---------------------------------------------------------------------------------------------
// Mapping a CMS article to the site's ArticleDetail

test("maps a CMS article to the site's article shape", () => {
  const a = toArticleDetail(cmsArticle());
  assert.equal(a.id, "cms-9e05391d-82b8-43cd-8a08-2fb016799de3");
  assert.equal(a.slug, "bybit-eyes-saudi-arabia");
  assert.equal(a.title, "Bybit eyes Saudi Arabia but awaits crypto rules");
  assert.equal(a.excerpt, "Bybit's chief executive said the exchange is interested in Saudi Arabia.");
  assert.equal(a.publishedAt, "2026-12-11T13:48:18.506Z");
  assert.equal(a.readingTimeMinutes, 3);
  assert.equal(a.status, "PUBLISHED");
  assert.equal(a.isFeatured, false);
  assert.equal(a.isTrending, false);
  assert.equal(a.isEditorsPick, false);
  assert.equal(a.sampleContent, false);
  assert.deepEqual(a.tags, ["Crypto"]);
  assert.equal(a.seoTitle, "Bybit Eyes Saudi Arabia");
  assert.equal(a.seoDescription, "Bybit CEO says the exchange wants to explore Saudi Arabia.");
  assert.equal(a.category.slug, "fintech");
  assert.ok(isCmsArticle(a));
  // The body travels as blocks for the article page, plus the source credit.
  assert.deepEqual(a.cms.blocks, cmsArticle().blocks);
  assert.deepEqual(a.cms.source, { name: "The National", url: "https://www.thenationalnews.com/x" });
});

test("a CMS author has a name but no profile page, avatar or role", () => {
  const a = toArticleDetail(cmsArticle());
  assert.equal(a.author.displayName, "Saudi Future Tech Staff");
  assert.equal(a.author.slug, "");
  assert.equal(a.author.avatarUrl, "");
  assert.equal(a.author.title, "");
  assert.ok(a.author.id.startsWith("cms-"));
});

test("without an image the article uses the site's no-image layout", () => {
  const a = toArticleDetail(cmsArticle());
  assert.equal(a.coverImageUrl, "");
  assert.equal(a.coverImageAlt, "");
  assert.equal(a.coverImageCaption, undefined);
  assert.equal(a.imageCredit, undefined);
});

test("an image from an allowed host is used, with its alt text or the title", () => {
  const url = "https://images.unsplash.com/photo-1?w=1200";
  assert.equal(toArticleDetail(cmsArticle({ imageUrl: url, imageAlt: "A skyline" })).coverImageUrl, url);
  assert.equal(toArticleDetail(cmsArticle({ imageUrl: url, imageAlt: "A skyline" })).coverImageAlt, "A skyline");
  assert.equal(toArticleDetail(cmsArticle({ imageUrl: url })).coverImageAlt, cmsArticle().title);
  assert.equal(toArticleDetail(cmsArticle({ imageUrl: "https://cms.example.com/media/a.jpg" })).coverImageUrl, "");
});

test("updatedAt is kept only when it is later than publishedAt", () => {
  assert.equal(toArticleDetail(cmsArticle({ updatedAt: "2026-12-11T12:00:00.000Z" })).updatedAt, undefined);
  assert.equal(toArticleDetail(cmsArticle({ updatedAt: null })).updatedAt, undefined);
  assert.equal(
    toArticleDetail(cmsArticle({ updatedAt: "2026-12-12T09:00:00.000Z" })).updatedAt,
    "2026-12-12T09:00:00.000Z"
  );
});

test("sections hold the body as plain text, split at each h2", () => {
  const { sections } = toArticleDetail(cmsArticle());
  assert.equal(sections.length, 3);
  assert.equal(sections[0].heading, undefined);
  assert.deepEqual(sections[0].paragraphs, ["Bybit is interested in Saudi Arabia.", "Second paragraph."]);
  assert.equal(sections[1].heading, "Regulatory hurdle");
  assert.deepEqual(sections[1].paragraphs, ["There is no framework.", "• one\n• two", "We have to wait."]);
  assert.equal(sections[2].heading, "AI risks");
  assert.deepEqual(sections[2].paragraphs, ["Quantum", "Source: The National"]);
});

test("groupBlocksBySection matches the sections one for one", () => {
  const blocks = cmsArticle().blocks;
  const groups = groupBlocksBySection(blocks);
  const { sections } = toArticleDetail(cmsArticle());
  assert.equal(groups.length, sections.length);
  groups.forEach((g, i) => assert.equal(g.heading, sections[i].heading));
  assert.equal(groups[0].blocks.length, 2);
  assert.deepEqual(groups[1].blocks.map((b) => b.type), ["p", "ul", "quote"]);
  assert.deepEqual(groups[2].blocks.map((b) => b.type), ["h3", "p"]);
  assert.deepEqual(groupBlocksBySection([]), []);
  // A body that opens with a heading has no untitled first section.
  assert.equal(groupBlocksBySection([{ type: "h2", inlines: [{ text: "Hi" }] }])[0].heading, "Hi");
});

test("list items are light: no body, no blocks", () => {
  const a = toArticleListItem(cmsArticle());
  assert.equal(a.id, "cms-9e05391d-82b8-43cd-8a08-2fb016799de3");
  assert.deepEqual(a.sections, []);
  assert.equal("cms" in a, false);
  assert.equal(a.category.slug, "fintech");
});

// ---------------------------------------------------------------------------------------------
// Categories

test("CMS categories map to this site's sections, with AI & Deep Tech as the default", () => {
  assert.equal(CMS_CATEGORY_MAP["ai-deep-tech"], "ai-deep-tech");
  assert.equal(CMS_CATEGORY_MAP["startups-investment"], "fintech");
  assert.equal(CMS_CATEGORY_MAP["vision-2030"], "smart-cities-infra");
  assert.equal(DEFAULT_SECTION_SLUG, "ai-deep-tech");
  assert.equal(mapCmsCategory("ai-deep-tech").slug, "ai-deep-tech");
  assert.equal(mapCmsCategory("startups-investment").slug, "fintech");
  assert.equal(mapCmsCategory("vision-2030").slug, "smart-cities-infra");
  assert.equal(mapCmsCategory("something-new").slug, "ai-deep-tech");
  assert.equal(mapCmsCategory(null).slug, "ai-deep-tech");
  assert.equal(toArticleDetail(cmsArticle({ category: null })).category.slug, "ai-deep-tech");
});

test("mapped sections are the site's real sections, with the same name and colour", () => {
  const source = readFileSync(new URL("../src/lib/categories.ts", import.meta.url), "utf8");
  for (const slug of new Set([...Object.values(CMS_CATEGORY_MAP), DEFAULT_SECTION_SLUG])) {
    const cat = mapCmsCategory(Object.keys(CMS_CATEGORY_MAP).find((k) => CMS_CATEGORY_MAP[k] === slug) ?? null);
    assert.equal(cat.slug, slug);
    const entry = source.split(/\n\s*\{\n/).find((chunk) => chunk.includes(`slug: '${slug}'`));
    assert.ok(entry, `site section ${slug} exists in src/lib/categories.ts`);
    assert.ok(entry.includes(`name: '${cat.name}'`), `name of ${slug} matches`);
    assert.ok(entry.includes(`color: '${cat.color}'`), `colour of ${slug} matches`);
    assert.ok(entry.includes(`id: '${cat.id}'`), `id of ${slug} matches`);
  }
});

// ---------------------------------------------------------------------------------------------
// Images

test("only images from hosts the site allows are used", () => {
  assert.equal(allowedImageUrl(null), null);
  assert.equal(allowedImageUrl("https://images.unsplash.com/p.jpg"), "https://images.unsplash.com/p.jpg");
  assert.equal(allowedImageUrl("https://res.cloudinary.com/x/p.jpg"), "https://res.cloudinary.com/x/p.jpg");
  assert.equal(allowedImageUrl("http://images.unsplash.com/p.jpg"), null);
  assert.equal(allowedImageUrl("https://evil.example/p.jpg"), null);
  assert.equal(allowedImageUrl("https://images.unsplash.com.evil.example/p.jpg"), null);
  assert.equal(allowedImageUrl("not a url"), null);
  // CENTRAL_CMS_MEDIA_ORIGIN adds one more origin.
  assert.equal(allowedImageUrl("https://cms.example.com/m/a.jpg", "https://cms.example.com"), "https://cms.example.com/m/a.jpg");
  assert.equal(allowedImageUrl("https://cms.example.com/m/a.jpg", "https://cms.example.com/"), "https://cms.example.com/m/a.jpg");
  assert.equal(allowedImageUrl("https://other.example.com/a.jpg", "https://cms.example.com"), null);
  assert.equal(allowedImageUrl("https://cms.example.com/m/a.jpg", "nonsense"), null);
  assert.equal(
    toArticleDetail(cmsArticle({ imageUrl: "https://cms.example.com/m/a.jpg" }), { mediaOrigin: "https://cms.example.com" })
      .coverImageUrl,
    "https://cms.example.com/m/a.jpg"
  );
});

// ---------------------------------------------------------------------------------------------
// Merging into lists

test("merge puts CMS articles among the site's own, newest first", () => {
  const ours = [own("a", "2026-12-10T00:00:00Z"), own("b", "2026-12-08T00:00:00Z")];
  const cms = [
    own("c", "2026-12-09T00:00:00Z", { id: "cms-c" }),
    own("d", "2026-12-11T00:00:00Z", { id: "cms-d" }),
    own("e", "2026-12-01T00:00:00Z", { id: "cms-e" }),
  ];
  assert.deepEqual(mergeArticles(ours, cms).map((a) => a.slug), ["d", "a", "c", "b", "e"]);
});

test("merge keeps the site's own order and drops a CMS article whose slug the site already has", () => {
  // The site's list is not strictly by date; its order is kept as is.
  const ours = [own("x", "2026-12-01T00:00:00Z"), own("y", "2026-12-05T00:00:00Z")];
  const cms = [own("y", "2026-12-11T00:00:00Z", { id: "cms-y" }), own("z", "2026-12-03T00:00:00Z", { id: "cms-z" })];
  // z is newer than x, so it goes before x; x stays before y; the CMS copy of y is dropped.
  assert.deepEqual(mergeArticles(ours, cms).map((a) => a.id), ["cms-z", "own-x", "own-y"]);
});

test("merge drops duplicate CMS slugs and ties go to the site's article first", () => {
  const ours = [own("a", "2026-12-10T00:00:00Z")];
  const cms = [
    own("c", "2026-12-10T00:00:00Z", { id: "cms-c" }),
    own("c", "2026-12-10T00:00:00Z", { id: "cms-c2" }),
  ];
  assert.deepEqual(mergeArticles(ours, cms).map((a) => a.id), ["own-a", "cms-c"]);
});

test("merge with no CMS articles returns the site's list unchanged", () => {
  const ours = [own("a", "2026-12-10T00:00:00Z")];
  assert.equal(mergeArticles(ours, []), ours);
});

test("promoteOwnLead keeps the lead slot for the site's own article when it has one", () => {
  const list = [
    own("c1", "2026-12-11T00:00:00Z", { id: "cms-1" }),
    own("c2", "2026-12-10T00:00:00Z", { id: "cms-2" }),
    own("a", "2026-12-09T00:00:00Z"),
    own("b", "2026-12-08T00:00:00Z"),
  ];
  assert.deepEqual(promoteOwnLead(list).map((a) => a.slug), ["a", "c1", "c2", "b"]);
  const onlyCms = list.slice(0, 2);
  assert.deepEqual(promoteOwnLead(onlyCms).map((a) => a.slug), ["c1", "c2"]);
  const ownFirst = [own("a", "2026-12-09T00:00:00Z"), list[0]];
  assert.equal(promoteOwnLead(ownFirst), ownFirst);
  assert.deepEqual(promoteOwnLead([]), []);
});

// ---------------------------------------------------------------------------------------------
// Reading from the CMS

test("the source reads this site's articles from the CMS and maps them", async () => {
  const { fn, calls } = fakeFetch(() => json({ articles: [apiArticle()] }));
  const source = createCmsSource({ baseUrl: "https://cms.test", fetchImpl: fn });
  assert.equal(source.enabled, true);
  const list = await source.listArticles();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, "cms-9e05391d-82b8-43cd-8a08-2fb016799de3");
  assert.equal(list[0].category.slug, "fintech");
  assert.deepEqual(list[0].sections, []);
  assert.equal(CMS_SITE, "saudi-future-tech");
  assert.match(calls[0].url, /^https:\/\/cms\.test\/api\/public\/articles\?website=saudi-future-tech&limit=\d+$/);
  // Next.js caches the fetch for at most 60 seconds.
  assert.deepEqual(calls[0].init.next, { revalidate: 60 });
});

test("the source finds one article by slug, with its body", async () => {
  const { fn, calls } = fakeFetch((url) =>
    url.includes("/bybit-eyes-saudi-arabia?") ? json({ article: apiArticle() }) : json({ error: "not found" }, 404)
  );
  const source = createCmsSource({ baseUrl: "https://cms.test", fetchImpl: fn });
  const a = await source.getArticle("bybit-eyes-saudi-arabia");
  assert.equal(a.title, "Bybit eyes Saudi Arabia but awaits crypto rules");
  assert.deepEqual(a.cms.blocks.map((b) => b.type), ["p", "h2", "p"]);
  assert.equal(a.sections[1].heading, "Regulatory hurdle");
  assert.equal(await source.getArticle("missing"), null);
  assert.match(calls[0].url, /\/api\/public\/articles\/bybit-eyes-saudi-arabia\?website=saudi-future-tech$/);
});

test("the source is off when the CMS address is unset, and never fetches", async () => {
  const { fn, calls } = fakeFetch(() => {
    throw new Error("must not fetch");
  });
  const source = createCmsSource({ baseUrl: undefined, fetchImpl: fn });
  assert.equal(source.enabled, false);
  assert.deepEqual(await source.listArticles(), []);
  assert.equal(await source.getArticle("bybit-eyes-saudi-arabia"), null);
  assert.equal(calls.length, 0);
  assert.equal(createCmsSource({ baseUrl: "  ", fetchImpl: fn }).enabled, false);
});

test("the shared getters follow CENTRAL_CMS_URL and are off without it", async () => {
  const saved = process.env.CENTRAL_CMS_URL;
  delete process.env.CENTRAL_CMS_URL;
  try {
    assert.deepEqual(await getCmsArticles(), []);
    assert.equal(await getCmsArticle("bybit-eyes-saudi-arabia"), null);
  } finally {
    if (saved !== undefined) process.env.CENTRAL_CMS_URL = saved;
  }
});

test("a CMS that is down gives empty results, not errors", async () => {
  const source = createCmsSource({
    baseUrl: "https://cms.test",
    fetchImpl: async () => {
      throw new Error("connection refused");
    },
    log: () => {},
  });
  assert.deepEqual(await source.listArticles(), []);
  assert.equal(await source.getArticle("bybit-eyes-saudi-arabia"), null);
});
