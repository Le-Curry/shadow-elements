import type {TouchButtonIconId} from '../game/touchLayout';

interface TouchButtonIconProps {
  icon: TouchButtonIconId;
  className?: string;
}

/**
 * Sharp, lightweight inline SVG icons for the 10 customizable touch button styles.
 * All icons inherit `currentColor` cleanly so signature rings (`cyan`, `orange`,
 * `magenta`, `teal`, `gold`) tint automatically without external requests or filters.
 */
export function TouchButtonIcon({icon, className = 'w-[50%] h-[50%]'}: TouchButtonIconProps) {
  switch (icon) {
    case 'label':
      return null;

    case 'fist':
      // Clenched Martial-Arts Fist (Default LIGHT)
      return (
        <svg viewBox="0 0 40 40" aria-hidden="true" className={`${className} fill-current`}>
          <rect x="8" y="13" width="5.2" height="12" rx="2.4" />
          <rect x="14" y="10.5" width="5.4" height="14" rx="2.5" />
          <rect x="20.2" y="11" width="5.4" height="13.5" rx="2.5" />
          <rect x="26.4" y="13.5" width="5" height="11.5" rx="2.3" />
          <path d="M9.5 23.5 H30.5 C31.5 23.5 32 28 29 31.5 C26.5 34.2 14 34.2 11.5 31.5 C8.5 28 8.5 23.5 9.5 23.5 Z" />
          <rect x="13" y="21" width="13.5" height="4.8" rx="2.4" fill="currentColor" fillOpacity="0.35" />
        </svg>
      );

    case 'katana':
      // Katana Slash (Default HEAVY)
      return (
        <svg viewBox="0 0 40 40" aria-hidden="true" className={`${className} fill-current`}>
          <path d="M32 7 C26 11, 19 18, 13.5 24.5 L16.5 27.5 C23 21.5, 29.5 14.5, 32 7 Z" />
          <rect x="9.5" y="21.5" width="11" height="3.2" rx="1.2" transform="rotate(45 15 23.1)" />
          <rect x="6.5" y="27" width="8.5" height="3.6" rx="1.4" transform="rotate(-45 10.7 28.8)" />
        </svg>
      );

    case 'kick':
      // Crescent Kick Foot Silhouette (Default KICK)
      return (
        <svg viewBox="0 0 40 40" aria-hidden="true" className={`${className} fill-current`}>
          <ellipse cx="14" cy="9" rx="2.6" ry="3.2" />
          <ellipse cx="19.5" cy="8.5" rx="1.8" ry="2.5" />
          <ellipse cx="23.6" cy="9.7" rx="1.5" ry="2.2" />
          <ellipse cx="27" cy="11.5" rx="1.3" ry="1.9" />
          <ellipse cx="29.6" cy="13.8" rx="1.1" ry="1.6" />
          <path d="M13 14 C19 12, 27 14, 27.5 19 C28 24, 23 26, 23.5 31 C24 35, 20 37, 16.5 36.5 C13 36, 11.5 32.5, 13 28 C14.2 24.5, 11 20, 13 14 Z" />
        </svg>
      );

    case 'shuriken':
      // Grapple Star (Default THROW)
      return (
        <svg viewBox="0 0 36 36" aria-hidden="true" className={`${className} fill-current`}>
          <path d="M18 2 L21 12.5 L31.5 9.5 L24 18 L31.5 26.5 L21 23.5 L18 34 L15 23.5 L4.5 26.5 L12 18 L4.5 9.5 L15 12.5 Z" />
          <circle cx="18" cy="18" r="3.1" fill="#070a0d" fillOpacity="0.65" />
        </svg>
      );

    case 'dash':
      // Shadow Dash (Default DODGE)
      return (
        <svg
          viewBox="0 0 32 32"
          aria-hidden="true"
          className={`${className} fill-none stroke-current`}
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M7 10 H16 M5 16 H14 M7 22 H16" opacity="0.65" />
          <path d="M19 8 L26 16 L19 24" />
        </svg>
      );

    case 'flame':
      // Flame Burst / Elemental Crest (Default SURGE)
      return (
        <svg viewBox="0 0 36 36" aria-hidden="true" className={`${className} fill-current`}>
          <path d="M18 4 C20 12, 26 15, 31 24 C25 21, 21 19, 18 20 C15 19, 11 21, 5 24 C10 15, 16 12, 18 4 Z" />
          <path d="M18 14 L22 28 L18 24 L14 28 Z" />
        </svg>
      );

    case 'cleave':
      // Heavy Cleave (Dual Crescent Slash Arc)
      return (
        <svg viewBox="0 0 40 40" aria-hidden="true" className={`${className} fill-current`}>
          <path d="M8 30 C13 18, 22 10, 34 8 C28 16, 22 24, 15 32 L11 29 Z" />
          <path d="M18 33 C23 26, 29 20, 35 16 C31 24, 27 29, 21 35 Z" opacity="0.72" />
        </svg>
      );

    case 'lightning':
      // Lightning Bolt
      return (
        <svg viewBox="0 0 36 36" aria-hidden="true" className={`${className} fill-current`}>
          <path d="M21 3 L8 20 H17 L14 33 L28 15 H19 Z" />
        </svg>
      );

    case 'lotus':
      // Lotus / Dragon Spirit Crest
      return (
        <svg viewBox="0 0 36 36" aria-hidden="true" className={`${className} fill-current`}>
          <path d="M18 5 C21.5 11, 22.5 17.5, 18 24 C13.5 17.5, 14.5 11, 18 5 Z" />
          <path d="M8 14 C12.5 15, 15.5 19, 16 25 C11 24, 8 20, 8 14 Z" opacity="0.88" />
          <path d="M28 14 C23.5 15, 20.5 19, 20 25 C25 24, 28 20, 28 14 Z" opacity="0.88" />
          <path d="M6 25 C12 27.5, 24 27.5, 30 25 C25 30, 11 30, 6 25 Z" />
        </svg>
      );
  }
}
