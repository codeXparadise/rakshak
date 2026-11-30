import Image from "next/image";
import Link from "next/link";
import { Phone } from "lucide-react";
import { copy } from "@/lib/copy";

export function Footer() {
  return (
    <footer className="mt-auto w-full border-t border-border-default bg-surface">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-6">
        <div className="flex flex-wrap items-center gap-5">
          <Link href="/" className="inline-flex items-center gap-2">
            <Image
              src="/images/rakshak-mark.png"
              alt=""
              width={24}
              height={26}
              className="h-6 w-auto object-contain"
            />
            <span className="font-heading text-caption font-bold tracking-tight text-strong">
              {copy.brand.name} · {copy.brand.portalName}
            </span>
          </Link>
          <span className="text-caption text-muted-ink">
            {copy.brand.disclaimer}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {copy.emergencyNumbers.map((item) => (
            <a
              key={item.code}
              href={item.href}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-md border border-accent-border bg-accent-soft px-3 text-caption font-semibold text-accent-primary transition-colors hover:bg-accent-primary hover:text-accent-primary-foreground"
            >
              <Phone className="size-3.5" aria-hidden="true" />
              <span className="font-mono tabular-nums">{item.code}</span>
            </a>
          ))}
        </div>
      </div>
    </footer>
  );
}
