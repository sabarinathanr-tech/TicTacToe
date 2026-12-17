import React, { useMemo, useState } from 'react';
import { CheckCircle2, Coins, Palette, Sparkles } from 'lucide-react';
import { InventoryItem, Profile, StoreItem, ThemeTokens } from '../types/platform';

interface ThemeShopPageProps {
  profile: Profile | null;
  storeItems: StoreItem[];
  inventory: InventoryItem[];
  onBuyItem: (itemId: string) => Promise<{ ok: boolean; error?: string }>;
  onEquipItem: (itemId: string) => Promise<{ ok: boolean; error?: string }>;
}

const SAMPLE_BOARD: (0 | 1 | null)[] = [
  0, null, 1,
  null, 0, null,
  1, null, 0,
];

const SampleThemeBoard: React.FC<{ tokens: ThemeTokens; active?: boolean }> = ({ tokens, active }) => {
  const boardBg = tokens['--board-bg'] || 'transparent';
  const gridLine = tokens['--grid-line'] || tokens['--cell-border'] || '#14b8a6';
  const xColor = tokens['--x-color'] || '#0d9488';
  const oColor = tokens['--o-color'] || '#f97316';
  const isTransparent = boardBg === 'transparent';

  return (
    <div
      style={{ backgroundColor: isTransparent ? '#faf8f5' : boardBg }}
      className="group/board relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-xl border border-black/5 p-4 transition-all duration-300"
    >
      <div className="relative aspect-square h-full max-h-[146px] transition-transform duration-300 group-hover/card:scale-105">
        <svg viewBox="0 0 300 300" className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true">
          <line x1="100" y1="12" x2="100" y2="288" stroke={gridLine} strokeWidth="9" strokeLinecap="round" />
          <line x1="200" y1="12" x2="200" y2="288" stroke={gridLine} strokeWidth="9" strokeLinecap="round" />
          <line x1="12" y1="100" x2="288" y2="100" stroke={gridLine} strokeWidth="9" strokeLinecap="round" />
          <line x1="12" y1="200" x2="288" y2="200" stroke={gridLine} strokeWidth="9" strokeLinecap="round" />
          {/* Subtle animated diagonal win showcase on hover/equipped */}
          <line
            x1="30"
            y1="30"
            x2="270"
            y2="270"
            stroke={xColor}
            strokeWidth="8"
            strokeLinecap="round"
            className={active ? 'animate-strike-draw opacity-90' : 'opacity-0 transition-opacity duration-300 group-hover/card:opacity-80'}
          />
        </svg>

        <div className="relative z-10 grid h-full w-full grid-cols-3 grid-rows-3">
          {SAMPLE_BOARD.map((val, idx) => (
            <div key={idx} className="flex items-center justify-center">
              {val === 0 && (
                <svg
                  viewBox="0 0 100 100"
                  className="h-[62%] w-[62%] transition-transform duration-200 group-hover/card:scale-105"
                >
                  <path
                    d="M25 25L75 75M75 25L25 75"
                    stroke={xColor}
                    strokeWidth="13"
                    strokeLinecap="round"
                  />
                </svg>
              )}
              {val === 1 && (
                <svg
                  viewBox="0 0 100 100"
                  className="h-[62%] w-[62%] transition-transform duration-200 group-hover/card:scale-105"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r="26"
                    fill="none"
                    stroke={oColor}
                    strokeWidth="12"
                  />
                </svg>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Color Swatch Strip */}
      <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded-full bg-white/85 px-1.5 py-1 shadow-sm backdrop-blur-xs">
        <span
          style={{ backgroundColor: isTransparent ? '#faf8f5' : boardBg }}
          className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15"
        />
        <span style={{ backgroundColor: xColor }} className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15" />
        <span style={{ backgroundColor: oColor }} className="h-2.5 w-2.5 rounded-full ring-1 ring-black/15" />
      </div>
    </div>
  );
};

export const ThemeShopPage: React.FC<ThemeShopPageProps> = ({
  profile,
  storeItems,
  inventory,
  onBuyItem,
  onEquipItem,
}) => {
  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const inventoryMap = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    for (const entry of inventory) {
      map.set(entry.item_id, entry);
    }
    return map;
  }, [inventory]);

  const handleBuy = async (item: StoreItem) => {
    setFeedback(null);
    setBusyItemId(item.id);
    const res = await onBuyItem(item.id);
    setBusyItemId(null);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error || 'Purchase failed.' });
    } else {
      setFeedback({ type: 'ok', text: `Unlocked ${item.name}! Click Equip to activate it.` });
    }
  };

  const handleEquip = async (item: StoreItem) => {
    setFeedback(null);
    setBusyItemId(item.id);
    const res = await onEquipItem(item.id);
    setBusyItemId(null);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error || 'Failed to equip theme.' });
    } else {
      setFeedback({ type: 'ok', text: `Equipped ${item.name}!` });
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <Palette className="h-6 w-6 text-teal-600" />
          <span>Theme Shop</span>
        </h1>

        <div className="flex items-center gap-2 rounded-xl border border-orange-200 bg-orange-50 px-4 py-2 text-sm font-bold text-orange-800 shadow-sm">
          <Coins className="h-4 w-4 text-orange-500" />
          <span>{profile ? `${profile.gold_balance} Gold` : '100 Gold'}</span>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            feedback.type === 'ok'
              ? 'border-teal-200 bg-teal-50 text-teal-800'
              : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Ludo King Style Colorful Theme Showcase Grid */}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {storeItems.map((item) => {
          const inv = inventoryMap.get(item.id);
          const isOwned = Boolean(inv) || item.price_gold === 0;
          const isEquipped = Boolean(inv?.is_equipped);
          const canAfford = (profile?.gold_balance ?? 0) >= item.price_gold;

          return (
            <div
              key={item.id}
              className={`group/card flex flex-col overflow-hidden rounded-2xl border bg-white p-3.5 shadow-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-md ${
                isEquipped
                  ? 'border-teal-400 ring-2 ring-teal-400/30'
                  : 'border-stone-200 hover:border-teal-300'
              }`}
            >
              <SampleThemeBoard tokens={item.theme_tokens} active={isEquipped} />

              <div className="mt-3 flex items-center justify-between gap-2 px-1">
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">{item.name}</h3>
                  <div className="mt-0.5 flex items-center gap-1 text-xs font-bold text-orange-700">
                    <Coins className="h-3.5 w-3.5 text-orange-500" />
                    <span>{item.price_gold === 0 ? 'Free' : `${item.price_gold} Gold`}</span>
                  </div>
                </div>

                {isEquipped ? (
                  <span className="inline-flex items-center gap-1 rounded-xl bg-teal-100 px-3 py-2 text-xs font-bold text-teal-800">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Equipped
                  </span>
                ) : isOwned ? (
                  <button
                    type="button"
                    disabled={busyItemId === item.id}
                    onClick={() => void handleEquip(item)}
                    className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-2 text-xs font-bold text-teal-700 transition-all duration-150 hover:bg-teal-100 active:scale-[0.98] disabled:opacity-50"
                  >
                    {busyItemId === item.id ? 'Equipping...' : 'Equip'}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={busyItemId === item.id || !canAfford}
                    onClick={() => void handleBuy(item)}
                    className="inline-flex items-center gap-1 rounded-xl bg-orange-500 px-4 py-2 text-xs font-bold text-white shadow-sm transition-all duration-150 hover:bg-orange-600 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      {busyItemId === item.id
                        ? 'Buying...'
                        : !canAfford
                          ? 'Need Gold'
                          : 'Buy'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
