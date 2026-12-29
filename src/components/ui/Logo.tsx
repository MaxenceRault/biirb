// Décoratif : le nom de l'app est toujours affiché ou annoncé à côté. Même dessin et mêmes couleurs que public/logo.svg, app/icon.svg et public/icons/*.png.
export function Logo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 160 160" aria-hidden="true" className={className}>
      <path
        fillRule="evenodd"
        d="M22 30C44 33 65 46 79 66L84 47C87 35 96 29 107 30C116 30 123 35 126 43L112 49C110 75 96 98 72 110C55 119 35 121 15 115L47 91C34 77 25 58 22 30ZM108 39A3.5 3.5 0 1 0 108 46A3.5 3.5 0 1 0 108 39Z"
        className="fill-logo-ink"
      />
      <path d="M128 43L145 48L128 56L119 51Z" className="fill-logo-beak" />
    </svg>
  );
}
