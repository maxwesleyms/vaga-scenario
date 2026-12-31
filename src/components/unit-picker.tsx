"use client";
import { useState } from "react";
import { Field, Select } from "./form";

export type UnitOptions = { id: string; name: string; blocks: { id: string; name: string }[] }[];
export function UnitPicker({ options }: { options: UnitOptions }) {
  const [condo, setCondo] = useState(options.length === 1 ? options[0]!.id : "");
  const blocks = options.find((o) => o.id === condo)?.blocks ?? [];
  return (
    <>
      <Select label="Condomínio" name="condominiumId" value={condo} onChange={(e) => setCondo(e.target.value)} required>
        <option value="">Selecione</option>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </Select>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="Bloco" name="blockId" key={condo} defaultValue={blocks.length === 1 ? blocks[0]!.id : ""} disabled={!condo} required>
          <option value="">Selecione</option>{blocks.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
        <Field label="Apartamento" name="apartment" maxLength={20} required />
      </div>
    </>
  );
}
