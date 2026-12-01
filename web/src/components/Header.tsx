"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icon, { LogoMark } from "@/components/Icon";
import ThemeToggle from "@/components/ThemeToggle";

const BASE_NAV = [
  { href: "/", label: "Carte" },
  { href: "/festivals", label: "Événements" },
  { href: "/artistes", label: "Artistes" },
  { href: "/genres", label: "Genres" },
  { href: "/regions", label: "Régions" },
  { href: "/nouveautes", label: "Nouveautés" },
  { href: "/suivis", label: "Suivis", icon: "heart" },
] as const;

const SEARCH_ITEM = { href: "/recherche", label: "Demander" } as const;

export default function Header({ searchEnabled = false }: { searchEnabled?: boolean }) {
  const NAV = searchEnabled
    ? [...BASE_NAV.slice(0, 2), SEARCH_ITEM, ...BASE_NAV.slice(2)]
    : BASE_NAV;
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const linkClass = (href: string) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
      isActive(href)
        ? "bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950 dark:text-fuchsia-200"
        : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
    }`;

  return (
    <header className="border-b border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3">
        <Link
          href="/"
          className="flex items-center gap-2 font-bold"
          onClick={() => setOpen(false)}
        >
          <LogoMark />
          <span className="text-lg tracking-tight">BPMap</span>
        </Link>

        <div className="flex items-center gap-1">
          <nav className="hidden items-center gap-1 md:flex" aria-label="Navigation principale">
            {NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 ${linkClass(item.href)}`}
                aria-current={isActive(item.href) ? "page" : undefined}
              >
                {"icon" in item && <Icon name={item.icon} size={16} filled={isActive(item.href)} />}
                {item.label}
              </Link>
            ))}
          </nav>

          <ThemeToggle className="md:ml-2" />

          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? "Fermer le menu" : "Ouvrir le menu"}
            aria-expanded={open}
            aria-controls="menu-mobile"
            className="inline-flex h-11 w-11 items-center justify-center rounded-md text-zinc-700 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fuchsia-500 md:hidden dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <Icon name={open ? "x" : "menu"} size={22} />
          </button>
        </div>
      </div>

      {open && (
        <nav
          id="menu-mobile"
          aria-label="Navigation mobile"
          className="border-t border-zinc-200 px-2 py-2 md:hidden dark:border-zinc-800"
        >
          {NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`flex items-center gap-2 rounded-md px-3 py-2.5 text-sm font-medium ${
                isActive(item.href)
                  ? "bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950 dark:text-fuchsia-200"
                  : "text-zinc-700 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-zinc-800"
              }`}
            >
              {"icon" in item && <Icon name={item.icon} size={16} filled={isActive(item.href)} />}
              {item.label}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}
