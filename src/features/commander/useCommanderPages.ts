import { useEffect, useState } from 'react';
import { BASICS } from '../../lib/compare';
import type { Card } from '../../lib/db';
import { cachedPage, NoPage, pagePath, showPage, type EdhPage } from '../../lib/edhrec';
import { norm } from '../../lib/names';
import { cardsByIds, cheapest, withCheapest } from '../../lib/scryfall';

const ids = (p: EdhPage | null) => [p?.card?.id, ...(p?.lists.flatMap((l) => l.cards.map((c) => c.id)) ?? [])].filter(Boolean) as string[];

/**
 * The commander page's EDHREC pages for the chosen bracket, budget and theme: the deck shown (`page`) and the page the
 * Forge suggests from (`recs`). A bracket or budget EDHREC has no decks for falls back to any (`noBracket`, `noBudget`
 * say so); a page saved earlier shows at once while the fresh one loads.
 */
export function useCommanderPages(kind: 'commander' | 'average', slug: string, bracket: string, tag: string, budget: string) {
  const path = pagePath(kind, slug, bracket, tag, budget);
  const [noBracket, setNoBracket] = useState(false);
  const [noBudget, setNoBudget] = useState(false);
  const [page, setPage] = useState<EdhPage | null>(null);
  const [recs, setRecs] = useState<EdhPage | null>(null);
  const [tags, setTags] = useState<EdhPage['tags']>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let live = true;
    setPage(null);
    setRecs(null);
    setError('');
    setNoBracket(false);
    setNoBudget(false);
    if (bracket || budget) {
      void (async () => {
        const exact = await cachedPage(path);
        if (exact) return;
        const base = await cachedPage(pagePath(kind, slug, '', tag, ''));
        if (live && base) {
          setPage((cur) => cur ?? base.page);
          if (base.page.tags?.length) setTags((cur) => (cur.length ? cur : base.page.tags));
        }
      })();
    }
    const onMainPage = (p: EdhPage) => {
      if (!live) return;
      setPage(p);
      if (p.tags?.length) setTags((cur) => (cur.length ? cur : p.tags));
    };
    const onRecsPage = (p: EdhPage) => {
      if (!live) return;
      setRecs(p);
      if (p.tags?.length) setTags((cur) => (cur.length ? cur : p.tags));
    };
    showPage(path, onMainPage)
      .catch((e) => {
        if (!(e instanceof NoPage) || !budget) throw e;
        if (live) setNoBudget(true);
        return showPage(pagePath(kind, slug, bracket, tag, ''), onMainPage);
      })
      .catch((e) => {
        if (!(e instanceof NoPage) || !bracket) throw e;
        if (live) setNoBracket(true);
        return showPage(pagePath(kind, slug, '', tag, ''), onMainPage);
      })
      .catch((e) => live && setError(e.message));
    if (kind === 'average')
      showPage(pagePath('commander', slug, bracket, tag, budget), onRecsPage)
        .catch(() => showPage(pagePath('commander', slug, bracket, tag, ''), onRecsPage))
        .catch(() => showPage(pagePath('commander', slug, '', tag, budget), onRecsPage))
        .catch(() => showPage(pagePath('commander', slug), onRecsPage))
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [path]);

  useEffect(() => {
    showPage(pagePath('commander', slug), (p) => setTags(p.tags)).catch(() => setTags([]));
  }, [slug]);

  return { path, page, recs, tags, error, noBracket, noBudget };
}

/** Scryfall cards (with their cheapest printing's price) for every card on the page, then for the suggestions. */
export function usePageCards(page: EdhPage | null, recs: EdhPage | null) {
  const [cards, setCards] = useState<Map<string, Card>>(new Map());
  useEffect(() => {
    const want = ids(page);
    let live = true;
    if (want.length)
      cardsByIds(want, undefined, (partial) => {
        if (live) setCards((prev) => new Map([...prev, ...partial]));
      })
        .then(async (m) => {
          if (!live) return;
          setCards((prev) => new Map([...prev, ...m]));
          const nonBasics = [...m.values()].map((c) => c.name).filter((n) => !BASICS.has(norm(n)));
          await cheapest(nonBasics, (ch) => {
            if (live) setCards((prev) => new Map([...prev, ...[...m].map(([id, c]) => [id, withCheapest(c, ch)!] as const)]));
          });
        })
        .catch(() => {});
    return () => {
      live = false;
    };
  }, [page]);
  useEffect(() => {
    const pageSet = new Set(ids(page));
    const want = ids(recs).filter((id) => !pageSet.has(id));
    let live = true;
    if (want.length)
      cardsByIds(want, undefined, (partial) => {
        if (live) setCards((prev) => new Map([...prev, ...partial]));
      }).catch(() => {});
    return () => {
      live = false;
    };
  }, [recs]);
  return cards;
}
