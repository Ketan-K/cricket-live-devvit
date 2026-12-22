interface IconProps {
  className?: string;
}

export function CricketBatIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M18.5 2.5L21.5 5.5" />
      <path d="M14.5 6.5L19.5 3.5L20.5 4.5L17.5 9.5" />
      <path d="M14.5 6.5L4.5 16.5a2.12 2.12 0 0 0 3 3L17.5 9.5Z" />
    </svg>
  );
}

export function CricketBallIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M6.5 6.5c3.5 3.5 7.5 7.5 11 11" strokeDasharray="2 2" />
      <path d="M17.5 17.5c-3.5-3.5-7.5-7.5-11-11" />
    </svg>
  );
}

export function CricketStumpsIcon({ className = 'h-3.5 w-3.5' }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M7 20V6" />
      <path d="M12 20V6" />
      <path d="M17 20V6" />
      <path d="M6 5h5" />
      <path d="M13 5h5" />
      <path d="M4 20h16" />
    </svg>
  );
}
