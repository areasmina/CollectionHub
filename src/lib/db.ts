import Dexie, { type Table } from 'dexie';

/** Scryfall card data we keep (cached). */
export interface Card {
  id: string;
  name: string;
  key: string; // norm(name)
  type: string;
  text: string;
  ci: string[];
  set?: string; // lowercase set code (e.g. 'cmm')
  cn?: string; // collector number
  img?: string;
  usd?: string;
  usdFoil?: string; // foil (else etched) price of this printing
  priceAt?: number; // when the shown price was fetched (cheapest-printing price: its own time)
  eur?: string;
  mana?: string;
  cmc?: number;
  buy?: string; // TCGplayer link from Scryfall
  legal: boolean;
  /** Scryfall rarity: 'common' | 'uncommon' | 'rare' | 'mythic' (also 'special', 'bonus'). Filled in from pv 3. */
  rarity?: string;
  /** Two-faced cards (transform, modal DFC): the back face's picture. Only set when the back has a picture of its own. */
  back?: string;
  pv?: number; // card-data version: 2 = has usdFoil, 3 = has rarity, 4 = has the back face
  at?: number; // fetched at (ms)
}
/** One printing in a binder. */
export interface Entry {
  id?: number;
  profile: number;
  cardId: string;
  name: string;
  qty: number;
  set?: string;
  cn?: string;
  foil?: boolean;
  finish?: 'normal' | 'foil' | 'etched';
  condition?: string;
  lang?: string;
  added?: number; // first seen (ManaBox 'Added', else import time), ms
  list?: string; // custom list tag inside binder (e.g. 'Trade', 'Commanders')
}
export interface DeckCard {
  name: string;
  qty: number;
  foil?: boolean; // the deck wants (and, when owned, your binder holds) the foil version
  category?: string; // custom user category (e.g. "Sac Outlet", "Wincon")
  tagColor?: string; // optional hex color tag for card border
}
export interface Deck {
  id?: number;
  profile: number;
  name: string;
  commander?: string;
  /** Second commander: a Partner, Friends forever, Background or Doctor's companion (colour identity = both). */
  partner?: string;
  /**
   * Copy policy (optional): 'shared' (default, also when missing) = a virtual list that may use any copy you own, as
   * always; 'reserved' = this deck holds its physical copies, and other reserved decks can't count them as available.
   */
  alloc?: 'shared' | 'reserved';
  /** EDHREC bracket page the deck was forged from ('cedh', 'optimized'…), when it came from a commander page. */
  source?: string;
  cards: DeckCard[];
  maybeboard?: DeckCard[]; // considering / testing cards (excluded from the 100-card count)
  updated: number;
  note?: string;
  tags?: string[];
  inactive?: boolean; // light off: a deck you're not playing now; its cards don't count as in use
  color?: string; // the deck's own colour (hex); its cards glow in it across the app
  /** The commander art picked for this deck (deck menu → CHANGE ART); pictures only, see lib/deckart. */
  cmdrArt?: import('./deckart').DeckArt;
  wins?: number;
  losses?: number;
}
export interface Profile {
  id: number;
  name: string;
  swaps?: Record<string, Record<string, string>>; // deck path -> missing card -> owned replacement
  bought?: string[]; // shopping list: card keys checked off
  pins?: Record<string, { in: string[]; out: string[] }>; // commander -> always in / never use
  /** The brain's settings and what it learned about this player (src/brain): synced with the rest of the profile. */
  brain?: {
    aggression?: 'patient' | 'hungry' | 'lethal';
    wildcards?: number; // WILDCARD slots, 0–3 (default 1)
    wild?: Record<string, { off?: boolean; roll?: number }>; // per commander: WILDCARD off, reroll count
    taste?: import('../brain/taste').TasteEvent[];
  };
  lists?: string[]; // user created custom lists inside this binder
}
/** A reusable card package (deck TOOLS → CARD PACKAGES): a named list of card names to drop into any deck.
 *  Lived in localStorage until Dec 2026 (lib/packages moves it here once, so it syncs with the binders and decks). */
export interface CardPackage {
  id: string;
  name: string;
  cards: string[];
  created: number;
}
export interface CachedPage {
  path: string;
  data: unknown;
  at: number;
}

/** Cheapest paper printing's USD price per card name (key = norm(name)). */
export interface Cheap {
  key: string;
  usd?: string;
  buy?: string;
  id?: string; // Scryfall id of that cheapest paper printing
  at: number;
}

class DB extends Dexie {
  cards!: Table<Card, string>;
  cheap!: Table<Cheap, string>;
  entries!: Table<Entry, number>;
  decks!: Table<Deck, number>;
  profiles!: Table<Profile, number>;
  edhrec!: Table<CachedPage, string>;
  packages!: Table<CardPackage, string>;
  constructor() {
    super('collectionhub');
    this.version(1).stores({ cards: 'id,key', entries: '++id,profile', decks: '++id,profile', profiles: 'id', edhrec: 'path' });
    this.version(2).stores({ cheap: 'key' });
    // Dec 2026: card packages move here from localStorage (added only; nothing else changes).
    this.version(3).stores({ packages: 'id' });
  }
}

export const db = new DB();
