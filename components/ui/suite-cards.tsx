import React from 'react';
import { cn } from '@/lib/utils';

export interface SuiteCardItem {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  description: string;
  rate: number;
  maxGuests: number;
  imageUrl: string;
  perks: string[];
}

export interface HoverRevealSuiteCardsProps {
  items: SuiteCardItem[];
  selectedSuiteCode?: string;
  onSelectSuite?: (suite: SuiteCardItem) => void;
  className?: string;
  cardClassName?: string;
}

export const HoverRevealSuiteCards: React.FC<HoverRevealSuiteCardsProps> = ({
  items,
  selectedSuiteCode,
  onSelectSuite,
  className,
  cardClassName,
}) => {
  return (
    <div
      role="list"
      aria-label="Mostar Heritage Suites Showcase"
      className={cn(
        'group grid w-full max-w-7xl grid-cols-1 gap-5 p-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5',
        className
      )}
    >
      {items.map((suite) => {
        const isSelected = selectedSuiteCode === suite.code;
        return (
          <div
            key={suite.id}
            role="listitem"
            tabIndex={0}
            aria-label={`${suite.title}, ${suite.subtitle}, €${suite.rate}/nt`}
            onClick={() => onSelectSuite?.(suite)}
            className={cn(
              'relative h-[430px] cursor-pointer overflow-hidden rounded-2xl bg-cover bg-center shadow-2xl transition-all duration-500 ease-out',
              'group-hover:scale-[0.96] group-hover:opacity-60 group-hover:blur-[2px]',
              'hover:!scale-[1.04] hover:!opacity-100 hover:!blur-none focus-visible:!scale-[1.04] focus-visible:!opacity-100 focus-visible:!blur-none',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#b89065] focus-visible:ring-offset-2 ring-offset-[#0b1110]',
              isSelected && 'ring-2 ring-[#b89065] !scale-[1.02] !opacity-100 !blur-none',
              cardClassName
            )}
            style={{ backgroundImage: `url(${suite.imageUrl})` }}
          >
            <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/40 to-black/15" />
            <div className="absolute top-4 left-4 right-4 flex items-center justify-between pointer-events-none">
              <span className="inline-flex rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-[#fdf1e1] backdrop-blur-md border border-white/10">
                €{suite.rate}/nt
              </span>
              <span className="inline-flex rounded-full bg-[#1b3b36]/80 px-2.5 py-1 text-xs font-semibold text-[#fdf1e1] backdrop-blur-md border border-[#1b3b36]">
                Up to {suite.maxGuests} Guests
              </span>
            </div>
            <div className="absolute bottom-0 left-0 right-0 p-5 text-[#fdf1e1]">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#b89065]">{suite.subtitle}</p>
              <h3 className="mt-1 text-xl font-bold font-serif leading-tight">{suite.title}</h3>
              <p className="mt-2 text-xs leading-relaxed text-white/80 line-clamp-2">{suite.description}</p>
              <button
                type="button"
                className={cn(
                  'mt-4 w-full rounded-lg py-2 text-center text-xs font-bold uppercase tracking-wider transition-transform duration-150 active:scale-95',
                  isSelected ? 'bg-[#1b3b36] text-[#fdf1e1] border border-[#b89065]' : 'bg-[#b89065] text-[#111411] hover:bg-[#c9a377]'
                )}
              >
                {isSelected ? '✓ Selected' : 'Reserve Suite'}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default HoverRevealSuiteCards;
