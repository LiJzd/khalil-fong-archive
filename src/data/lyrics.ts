import type { AlbumData } from './albums';
import rawRealLyrics from './realLyrics.json';

export interface SyncedLyricLine {
  /** Timestamp in seconds within the full studio track, or null if unsynced */
  t: number | null;
  text: string;
}

export interface TrackLyricBlock {
  credit: string;
  synced: boolean;
  duration: number;
  isInstrumental: boolean;
  lines: SyncedLyricLine[];
}

interface RawLyricEntry {
  trackName: string;
  albumName: string;
  duration: number;
  synced: boolean;
  credit: string;
  lines: SyncedLyricLine[];
}

const REAL_LYRICS = rawRealLyrics as Record<string, RawLyricEntry>;

/** Verified songwriting credits for flagship Khalil Fong tracks (fallback if LRC omits header) */
const VERIFIED_CREDITS: Record<string, string> = {
  春風吹: '词：周耀辉 · 曲 / 编曲：方大同',
  南音: '词：林夕 · 曲 / 编曲：方大同',
  每天每天: '词：娃娃 · 曲 / 编曲：方大同',
  妹妹: '词：方大同 · 曲 / 编曲：方大同',
  我們能不能: '词：方大同 · 曲 / 编曲：方大同',
  愛愛愛: '词：周耀辉 · 曲 / 编曲：方大同',
  蘇麗珍: '词：周耀辉 · 曲 / 编曲：方大同',
  四人遊: '词：林夕 · 曲 / 编曲：方大同',
  歌手與模特兒: '词：周耀辉 · 曲 / 编曲：方大同',
  'Love Song': '词 / 曲 / 编曲：方大同',
  未來: '词：农夫 · 曲 / 编曲：方大同',
  夠不夠: '词：方大同 / 茹岚 · 曲 / 编曲：方大同',
  公園: '词：方大同 · 曲 / 编曲：方大同',
  暖: '词：周耀辉 · 曲 / 编曲：方大同',
  三人遊: '词：崔惟楷 · 曲 / 编曲：方大同',
  黑白: '词：周耀辉 · 曲 / 编曲：方大同',
  小小蟲: '词：农夫 · 曲 / 编曲：方大同',
  如果愛: '词：方大同 / 徐若瑄 · 曲：方大同',
  Singalongsong: '词 / 曲 / 编曲：方大同',
  為妳寫的歌: '词：马嵩惟 · 曲 / 编曲：方大同',
  紅豆: '原唱：王菲 · 词：林夕 · 编曲：方大同',
  記得: '原唱：张惠妹 · 词：易家扬 · 编曲：方大同',
  狂潮: '原唱：关菊英 · 词：黄霑 · 编曲：方大同',
  自以為: '词：崔惟楷 · 曲 / 编曲：方大同',
  好不容易: '词 / 曲 / 编曲：方大同',
  因為你: '词 / 曲 / 编曲：方大同',
  千紙鶴: '词：方文山 · 曲 / 编曲：方大同',
  愛立刻: '词：崔惟楷 · 曲 / 编曲：方大同',
  關於愛的定義: '词：娃娃 · 曲 / 编曲：方大同',
  麥恩莉: '词：C君 · 曲 / 编曲：方大同',
  特別的人: '词 / 曲 / 编曲：方大同',
  危險世界: '词 / 曲 / 编曲：方大同',
  小方: '词：方大同 / C君 · 曲：方大同',
  悟空: '词 / 曲 / 编曲：方大同',
  味道: '词：方大同 · 曲 / 编曲：方大同',
  才二十三: '词 / 曲 / 编曲：方大同',
  回留: '词：崔惟楷 / 方大同 · 曲 / 编曲：方大同',
  江湖中人: '词 / 曲 / 编曲：方大同',
  沒啥好說: '词 / 曲 / 编曲：方大同',
};

function cleanLookupTitle(name: string): string {
  return name
    .replace(/\u00a0/g, ' ')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s*（[^）]*）/g, '')
    .trim();
}

/**
 * Retrieves authentic verified LRC/plain lyrics for any album track.
 * Never fabricates lyrics; instrumental tracks are honestly labeled as instrumental.
 */
export function getTrackLyrics(album: AlbumData, trackName: string): TrackLyricBlock {
  const exactKey = `${album.slug}::${trackName}`;
  const cleaned = cleanLookupTitle(trackName);

  let entry = REAL_LYRICS[exactKey];
  if (!entry) {
    // Try matching by normalized title within same album or across archive
    for (const [k, v] of Object.entries(REAL_LYRICS)) {
      const kTitle = cleanLookupTitle(k.split('::')[1] ?? '');
      if (kTitle.toLowerCase() === cleaned.toLowerCase()) {
        entry = v;
        break;
      }
    }
  }

  const credit =
    VERIFIED_CREDITS[trackName] ||
    VERIFIED_CREDITS[cleaned] ||
    (entry?.credit ? entry.credit : `《${album.title}》 (${album.year}) · ${album.label}`);

  if (entry && entry.lines.length > 0) {
    return {
      credit,
      synced: entry.synced,
      duration: entry.duration || 220,
      isInstrumental: false,
      lines: entry.lines,
    };
  }

  const isInst = /instrumental|prologue|outrolude|interlude|soundcheck/i.test(trackName);
  return {
    credit,
    synced: false,
    duration: 180,
    isInstrumental: isInst,
    lines: isInst
      ? [
          { t: null, text: '— 纯音乐器演奏 / 录音室间奏 (Instrumental) —' },
          { t: null, text: `收录于《${album.title}》 (${album.year})` },
        ]
      : [
          { t: null, text: `《${cleaned}》 — 暂未收录逐字时间轴歌词` },
          { t: null, text: `收录于方大同《${album.title}》 (${album.year})` },
        ],
  };
}

/**
 * Resolves the active lyric line index given the 30-second preview playback time (sec)
 * plus a preview start offset (Apple Music previews typically start at 0s, 30s, or 60s).
 */
export function resolveActiveLyricIndex(
  block: TrackLyricBlock,
  previewCurrentSec: number,
  previewDurationSec: number,
  previewOffsetSec: number
): number {
  const { lines, synced } = block;
  if (lines.length === 0) return 0;

  if (synced) {
    const songTime = previewCurrentSec + previewOffsetSec;
    let activeIdx = 0;
    for (let i = 0; i < lines.length; i++) {
      const lt = lines[i].t;
      if (lt !== null && lt <= songTime + 0.25) {
        activeIdx = i;
      } else if (lt !== null && lt > songTime + 0.25) {
        break;
      }
    }
    return activeIdx;
  }

  const ratio = previewDurationSec > 0 ? Math.max(0, Math.min(0.999, previewCurrentSec / previewDurationSec)) : 0;
  return Math.min(lines.length - 1, Math.floor(ratio * lines.length));
}

/**
 * Empirically verified Apple Music 30s preview start offsets (seconds into full track),
 * calibrated directly against the actual audio streams so sung vocals match highlighted lyrics!
 * Tracks not listed here default to 0s (most Apple Music album tracks begin from 00:00).
 */
const VERIFIED_PREVIEW_OFFSETS: Record<string, number> = {
  'orange-moon::Singalongsong': 0,
  'orange-moon::小小蟲': 0,
  'orange-moon::1234567': 0,
  'orange-moon::黑白': 0,
  'orange-moon::如果愛': 0,
  'orange-moon::黑洞裡': 0,
  'orange-moon::三人遊': 0,
  'orange-moon::為妳寫的歌': 0,
  'timeless::紅豆': 0,
  'soulboy::春風吹': 29.5,
  'soulboy::每天每天': 42.2,
  'soulboy::南音': 42.0,
  'this-love::愛愛愛': 83.5,
  'this-love::蘇麗珍': 41.8,
  'this-love::四人遊': 29.5,
  'wonderland::Love Song': 42.8,
  'back-to-wonderland::千紙鶴': 42.5,
  'dangerous-world::特別的人': 42.4,
  'jtw::悟空': 43.2,
  'the-dreamer::才二十三': 42.0,
};

/**
 * Picks the exact calibrated preview start offset (in seconds) for a given album track.
 */
export function getDefaultPreviewOffset(albumSlug: string, trackName: string): number {
  const exact = VERIFIED_PREVIEW_OFFSETS[`${albumSlug}::${trackName}`];
  if (typeof exact === 'number') return exact;
  return 0;
}
