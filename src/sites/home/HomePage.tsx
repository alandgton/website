import React, { useRef, useState } from 'react';
import { Home, User } from 'lucide-react';
import { CenteredSubsiteHeader } from '../shared/FloatingHeader';
import { CatCard } from './components/CatCard';
import {
  type CatId,
  DEFAULT_HOME_CAT_ID,
  HOME_CATS,
  HOME_PROFILE_CONFIG,
  HomeCatConfig,
  HomeProfileConfig,
} from './config/home.config';

interface ProfileAvatarProps {
  photoUrl?: string;
  photoAlt: string;
}

const ProfileAvatar: React.FC<ProfileAvatarProps> = ({ photoUrl, photoAlt }) => {
  if (photoUrl) {
    return (
      <img
        src={photoUrl}
        alt={photoAlt}
        className="h-12 w-12 sm:h-14 sm:w-14 rounded-full border border-sky-400/35 object-cover shrink-0"
      />
    );
  }

  return (
    <div
      role="img"
      aria-label={photoAlt}
      className="h-12 w-12 sm:h-14 sm:w-14 rounded-full border border-sky-400/35 bg-gradient-to-br from-sky-500/20 via-slate-900 to-slate-950 flex items-center justify-center shrink-0"
    >
      <User className="h-5 w-5 sm:h-6 sm:w-6 text-sky-300/85" aria-hidden="true" />
    </div>
  );
};

interface HomePageProps {
  profile?: HomeProfileConfig;
  cat?: HomeCatConfig;
  cats?: HomeCatConfig[];
}

function resolveInitialCatId(cats: HomeCatConfig[]): CatId {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('cat');
    const matched = cats.find((c) => c.id === param);
    if (matched) return matched.id;
  }
  return cats.find((c) => c.id === DEFAULT_HOME_CAT_ID)?.id ?? cats[0]?.id ?? DEFAULT_HOME_CAT_ID;
}

/**
 * Alan Ton @ Home — Minimal personal profile card and interactive 3D cats (Candy & Gilbert)
 * matching the site's dark slate/sky aesthetic.
 */
export const HomePage: React.FC<HomePageProps> = ({
  profile = HOME_PROFILE_CONFIG,
  cat,
  cats = HOME_CATS,
}) => {
  const catList = cat ? [cat] : cats;
  const [activeCatId, setActiveCatId] = useState<CatId>(() => resolveInitialCatId(catList));
  const tabRefs = useRef<Partial<Record<CatId, HTMLButtonElement | null>>>({});

  const activeCat = catList.find((c) => c.id === activeCatId) ?? catList[0];

  const selectCat = (nextId: CatId) => {
    setActiveCatId(nextId);
    if (typeof window !== 'undefined' && catList.length > 1) {
      const url = new URL(window.location.href);
      if (nextId === DEFAULT_HOME_CAT_ID) {
        url.searchParams.delete('cat');
      } else {
        url.searchParams.set('cat', nextId);
      }
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    if (catList.length <= 1) return;
    let targetIndex: number | null = null;
    if (e.key === 'ArrowRight') {
      targetIndex = (currentIndex + 1) % catList.length;
    } else if (e.key === 'ArrowLeft') {
      targetIndex = (currentIndex - 1 + catList.length) % catList.length;
    } else if (e.key === 'Home') {
      targetIndex = 0;
    } else if (e.key === 'End') {
      targetIndex = catList.length - 1;
    }
    if (targetIndex === null) return;
    e.preventDefault();
    const nextCat = catList[targetIndex];
    selectCat(nextCat.id);
    tabRefs.current[nextCat.id]?.focus();
  };

  return (
    <div className="relative min-h-screen bg-slate-950 text-slate-100 selection:bg-sky-500/30 selection:text-sky-200 overflow-x-hidden">
      {/* Subtle atmospheric glow matching LandingPage and WorkPage */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.08),transparent_70%)]"
        aria-hidden="true"
      />

      <CenteredSubsiteHeader section="Home" icon={Home} position="sticky" />

      <main className="relative z-10 mx-auto w-full max-w-[624px] space-y-3 px-3.5 pt-4 pb-14 sm:px-6 sm:pt-6">
        <section
          aria-label="Profile"
          className="w-full rounded-2xl border border-slate-800/90 bg-slate-900/75 px-4 py-4 sm:px-5 sm:py-4 backdrop-blur-md shadow-2xl shadow-black/40"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <ProfileAvatar
              photoUrl={profile.photoUrl}
              photoAlt={profile.photoAlt}
            />

            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-semibold tracking-tight text-white leading-tight">
                {profile.name}
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-slate-300 leading-snug">
                {profile.subtitle}
              </p>
            </div>
          </div>
        </section>

        {catList.length > 1 && (
          <div className="flex items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Choose a cat"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-800/90 bg-slate-900/75 p-1 backdrop-blur-md shadow-lg shadow-black/30"
            >
              {catList.map((entry, idx) => {
                const isActive = entry.id === activeCat.id;
                return (
                  <button
                    key={entry.id}
                    ref={(el) => {
                      tabRefs.current[entry.id] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`cat-tab-${entry.id}`}
                    aria-selected={isActive}
                    aria-controls={`cat-tabpanel-${entry.id}`}
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => selectCat(entry.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
                      isActive
                        ? 'border-sky-400/40 bg-slate-800/90 text-white shadow-sm'
                        : 'border-transparent text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="inline-flex items-center -space-x-1"
                    >
                      {entry.swatchColors.map((hex, sIdx) => (
                        <span
                          key={`${entry.id}-swatch-${sIdx}`}
                          className="h-2.5 w-2.5 rounded-full ring-1 ring-slate-950/80"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </span>
                    <span>{entry.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div
          role="tabpanel"
          id={`cat-tabpanel-${activeCat.id}`}
          aria-labelledby={catList.length > 1 ? `cat-tab-${activeCat.id}` : undefined}
        >
          <CatCard key={activeCat.id} config={activeCat} />
        </div>
      </main>
    </div>
  );
};
