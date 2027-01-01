import type { ReactNode } from "react";
import { BrandProvider } from "@/components/brand";
import { residentBrand } from "@/server/condo-logo";
import { requireUser } from "@/server/session";

/** Passo a passo do morador: sem menu, com o logo do condomínio. */
export default async function StepsLayout({ children }: { children: ReactNode }) {
  return <BrandProvider brand={await residentBrand(await requireUser())}>{children}</BrandProvider>;
}
