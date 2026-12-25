// Single consistent icon set (24x24, 1.8px stroke, rounded caps/joins)

const svgProps = {
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function HomeIcon() {
  return (
    <svg {...svgProps}>
      <path d="M3 10.5 12 3l9 7.5" />
      <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
      <path d="M9.5 21v-6h5v6" />
    </svg>
  );
}

export function ActivityIcon() {
  return (
    <svg {...svgProps}>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="M8 9h8" />
      <path d="M8 13h8" />
      <path d="M8 17h5" />
    </svg>
  );
}

export function BellIcon() {
  return (
    <svg {...svgProps}>
      <path d="M18 9a6 6 0 1 0-12 0c0 7-3 8-3 8h18s-3-1-3-8" />
      <path d="M10.3 20a2 2 0 0 0 3.4 0" />
    </svg>
  );
}

export function UserIcon() {
  return (
    <svg {...svgProps}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c1.6-3.6 4.7-5.5 8-5.5s6.4 1.9 8 5.5" />
    </svg>
  );
}

export function SwapIcon() {
  return (
    <svg {...svgProps} width={20} height={20}>
      <path d="M7 4v16" />
      <path d="m3 8 4-4 4 4" />
      <path d="M17 20V4" />
      <path d="m13 16 4 4 4-4" />
    </svg>
  );
}

export function TruckIcon() {
  return (
    <svg {...svgProps} width={24} height={24}>
      <path d="M2 7h12v9H2z" />
      <path d="M14 10h4l3 3v3h-7z" />
      <circle cx="6.5" cy="17.5" r="2" />
      <circle cx="17.5" cy="17.5" r="2" />
    </svg>
  );
}

export function BoxIcon() {
  return (
    <svg {...svgProps} width={24} height={24}>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3z" />
      <path d="M12 12 4 7.5" />
      <path d="m12 12 8-4.5" />
      <path d="M12 12v9" />
    </svg>
  );
}

export function ChevronRightIcon() {
  return (
    <svg {...svgProps} width={20} height={20}>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}
