const PATHS: Record<string, string> = {
  check: "M4 12.5 9.5 18 20 6.5",
  plus: "M12 5v14M5 12h14",
  trash: "M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13",
  "search-off": "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20 20M8 10.5h5",
  split: "M12 20v-7M12 13 6 6M12 13l6-7M4 6h4M16 6h4",
  stop: "M7 7h10v10H7z",
  alert: "M12 4 21 19.5H3L12 4ZM12 10v4.5M12 17.2v.3",
  shield: "M12 3.5 19 6v5.5c0 4.2-3 7.4-7 9-4-1.6-7-4.8-7-9V6l7-2.5ZM8.8 12.2l2.3 2.3 4.2-4.6",
  close: "M6 6l12 12M18 6 6 18",
  doc: "M7 3.5h7l4 4V20.5H7zM14 3.5V8h4M9.5 12h6M9.5 15.5h6",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  upload: "M12 16V5M7.5 9.5 12 5l4.5 4.5M5 19h14",
  download: "M12 5v11M7.5 11.5 12 16l4.5-4.5M5 19h14",
  arrow: "M5 12h14M13 6l6 6-6 6",
  back: "M19 12H5M11 6l-6 6 6 6",
  report: "M6 3.5h12v17H6zM9 8h6M9 11.5h6M9 15h3.5",
  sources: "M4 5.5h6.5v13H4zM13.5 5.5H20v13h-6.5z",
  copy: "M8.5 8.5h11v11h-11zM15.5 8.5v-4h-11v11h4",
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      <path d={PATHS[name] ?? ""} />
    </svg>
  );
}
