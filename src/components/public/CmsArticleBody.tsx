import React from 'react';
import type { CmsBlock, CmsInline } from '@/lib/cms/cms-client';

/**
 * The body of a Central CMS article, rendered from blocks (plain data) with React elements in the
 * site's article styles. CMS HTML is never put into the page as HTML.
 */

const LINK_REL = 'nofollow noopener noreferrer';
const WEB_LINK = /^https?:\/\//i;

function Inlines({ inlines }: { inlines: CmsInline[] }) {
  return (
    <>
      {inlines.map((inline, i) => {
        let node: React.ReactNode = inline.text;
        if (inline.italic) node = <em>{node}</em>;
        if (inline.bold) node = <strong>{node}</strong>;
        if (inline.href && WEB_LINK.test(inline.href)) {
          node = (
            <a href={inline.href} target="_blank" rel={LINK_REL} className="text-ink link-rule hover:text-clay">
              {node}
            </a>
          );
        }
        return <React.Fragment key={i}>{node}</React.Fragment>;
      })}
    </>
  );
}

function Block({ block, previous, dropCap }: { block: CmsBlock; previous?: CmsBlock; dropCap: boolean }) {
  switch (block.type) {
    case 'p': {
      // .prose-sft spaces paragraphs that follow paragraphs; give the same gap after a list or quote.
      const gap = previous && previous.type !== 'p' && previous.type !== 'h3' ? 'mt-[1.25em]' : '';
      return (
        <p className={[dropCap ? 'drop-cap' : '', gap].filter(Boolean).join(' ') || undefined}>
          <Inlines inlines={block.inlines} />
        </p>
      );
    }
    // Each h2 opens a section and is rendered by CmsBodySection; any other heading is a subheading.
    case 'h2':
    case 'h3':
      return (
        <h3 className="mt-10 mb-4 font-serif text-[1.375rem] leading-snug text-ink">
          <Inlines inlines={block.inlines} />
        </h3>
      );
    case 'quote':
      return (
        <blockquote className="my-10 border-l-2 border-clay pl-6 sm:pl-8 font-serif italic text-[1.25rem] leading-snug text-ink">
          <Inlines inlines={block.inlines} />
        </blockquote>
      );
    case 'ul':
    case 'ol': {
      const List = block.type;
      return (
        <List className={`my-6 space-y-2 pl-6 marker:text-clay ${block.type === 'ol' ? 'list-decimal' : 'list-disc'}`}>
          {block.items.map((item, i) => (
            <li key={i}>
              <Inlines inlines={item} />
            </li>
          ))}
        </List>
      );
    }
    default:
      return null;
  }
}

interface CmsBodySectionProps {
  heading?: string;
  /** The id the page's "In this story" list links to. */
  headingId?: string;
  blocks: CmsBlock[];
  /** Opens the article: its first paragraph gets the drop cap, like the site's own articles. */
  isFirst: boolean;
}

/** One section of a CMS article body: an optional h2 and its blocks. */
export function CmsBodySection({ heading, headingId, blocks, isFirst }: CmsBodySectionProps) {
  return (
    <section aria-labelledby={heading ? headingId : undefined}>
      {heading && (
        <h2 id={headingId} className="scroll-mt-28 mt-14 mb-5 font-serif text-display-sm text-ink">
          {heading}
        </h2>
      )}
      {blocks.map((block, i) => (
        <Block key={i} block={block} previous={blocks[i - 1]} dropCap={isFirst && i === 0 && block.type === 'p'} />
      ))}
    </section>
  );
}
