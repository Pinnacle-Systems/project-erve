export function MobileIcon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    home: 'M3 10 12 3l9 7M5 9v12h5v-7h4v7h5V9',
    jobs: 'M8 5V3h8v2M4 5h16v16H4zM8 10h8M8 15h8',
    production: 'm8 4 12 8-12 8z',
    quantity: 'M4 4h16v16H4zM8 8h8M8 12h3M8 16h3M15 12v4M13 14h4',
    quality: 'm12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6zM8 12l3 3 5-6',
    retry: 'M4 10a8 8 0 1 1 1 8M4 4v6h6',
    back: 'm14 5-7 7 7 7',
    next: 'm9 5 7 7-7 7',
  };
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name] ?? paths.jobs} />
    </svg>
  );
}
