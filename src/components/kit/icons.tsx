import type { ReactNode } from 'react';

const icon = (children: ReactNode) => function Icon({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {children}
    </svg>
  );
};

export const HomeIcon = icon(<path d="M4 11.2 12 4l8 7.2V19a1.4 1.4 0 0 1-1.4 1.4H15v-5.2H9v5.2H5.4A1.4 1.4 0 0 1 4 19z" />);
export const DexIcon = icon(<><rect x="4.5" y="3" width="15" height="18" rx="2.6" /><circle cx="9" cy="7.6" r="1.7" /><path d="M8 13h8M8 16.8h5" /></>);
export const CardsIcon = icon(<><rect x="8.6" y="3.4" width="11" height="15" rx="1.9" transform="rotate(9 14 11)" /><path d="m7.3 6.1-2.5.6a1.6 1.6 0 0 0-1.2 2l2.7 10.6a1.6 1.6 0 0 0 2 1.2l4-1" /></>);
export const BoxIcon = icon(<><path d="M4 8.5h16V18a2.4 2.4 0 0 1-2.4 2.4H6.4A2.4 2.4 0 0 1 4 18z" /><path d="M4 8.5 6 4h12l2 4.5M9.6 12.4h4.8" /></>);
export const HuntIcon = icon(<><path d="M12 21s7-6.2 7-11.4A7 7 0 0 0 5 9.6C5 14.8 12 21 12 21z" /><circle cx="12" cy="9.7" r="2.5" /></>);
export const BackIcon = icon(<path d="m14.5 5-7 7 7 7" />);
export const NextIcon = icon(<path d="m9.5 5 7 7-7 7" />);
export const CloseIcon = icon(<path d="M6 6l12 12M18 6 6 18" />);
export const SearchIcon = icon(<><circle cx="10.7" cy="10.7" r="6.2" /><path d="m15.4 15.4 4.6 4.6" /></>);
export const GridIcon = icon(<><rect x="4" y="4" width="6.5" height="6.5" rx="1.4" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.4" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.4" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.4" /></>);
export const ListIcon = icon(<path d="M9 6h11M9 12h11M9 18h11M4.6 6h.01M4.6 12h.01M4.6 18h.01" />);
export const SoundIcon = icon(<><path d="M4 9.6v4.8h3.4L12 18.6V5.4L7.4 9.6z" /><path d="M15.6 9a4.2 4.2 0 0 1 0 6M18.2 6.4a8 8 0 0 1 0 11.2" /></>);
export const FlipIcon = icon(<><path d="M4 12a8 8 0 0 1 13.7-5.6L20 8.6M20 4v4.6h-4.6" /><path d="M20 12a8 8 0 0 1-13.7 5.6L4 15.4M4 20v-4.6h4.6" /></>);
export const ArtIcon = icon(<><rect x="3.5" y="5" width="17" height="14" rx="2.2" /><circle cx="8.6" cy="9.8" r="1.5" /><path d="m4 17 5-4.4 3 2.6 3.6-3.8L20.4 16" /></>);
export const MoveIcon = icon(<path d="M4 8.5h13.5M13.6 4.4l4 4.1-4 4M20 15.5H6.5M10.4 11.4l-4 4.1 4 4" />);
export const CheckIcon = icon(<path d="m5 12.6 4.6 4.6L19.4 7" />);
export const PlusIcon = icon(<path d="M12 5v14M5 12h14" />);
export const DownIcon = icon(<path d="m6 9.5 6 6 6-6" />);
export const MoreIcon = icon(<path d="M5.5 12h.01M12 12h.01M18.5 12h.01" strokeWidth="3.4" />);
export const SortIcon = icon(<path d="M7 5v14M3.8 15.8 7 19l3.2-3.2M14 6.5h6.5M14 12h5M14 17.5h3.4" />);

/** A Poké Ball: filled when caught, an outline when not. */
export function Ball({ caught = true, size = 18 }: { caught?: boolean; size?: number }) {
  return caught ? (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <circle cx="12" cy="12" r="10.4" fill="#fff" />
      <path d="M1.6 12a10.4 10.4 0 0 1 20.8 0z" fill="#e3203a" />
      <path d="M1.6 12h20.8" stroke="#1c2529" strokeWidth="2.2" />
      <circle cx="12" cy="12" r="10.4" fill="none" stroke="#1c2529" strokeWidth="2" />
      <circle cx="12" cy="12" r="3.5" fill="#fff" stroke="#1c2529" strokeWidth="2" />
    </svg>
  ) : (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" opacity="0.32" aria-hidden>
      <circle cx="12" cy="12" r="10.2" /><path d="M1.8 12h6.8M15.4 12h6.8" /><circle cx="12" cy="12" r="3.4" />
    </svg>
  );
}
