import type { Brand } from "@parergon/react";
import { brands } from "@parergon/react/brand";

export type BrandId = "default" | keyof typeof brands;
export const BRAND_IDS: readonly BrandId[] = ["default", ...(Object.keys(brands) as (keyof typeof brands)[])];
export const brandOf = (id: BrandId): Brand | undefined => (id === "default" ? undefined : brands[id]);
export const brandLabel = (id: BrandId) => (id === "default" ? "Parergon" : brands[id].name);

/** Picks the brand answers and catalog examples render in (PRD §12 branded themes). */
export function BrandPicker({ value, onChange, id }: { value: BrandId; onChange: (b: BrandId) => void; id: string }) {
  return (
    <label className="brand-picker" htmlFor={id}>
      <span>Brand</span>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value as BrandId)}>
        {BRAND_IDS.map((b) => (
          <option key={b} value={b}>
            {brandLabel(b)}
          </option>
        ))}
      </select>
    </label>
  );
}
