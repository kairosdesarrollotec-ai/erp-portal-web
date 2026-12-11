import { useCanViewActors } from './useCanViewActors';
import type { ResponsibleOption } from './useResponsibleOptions';

interface Props {
  value: string;
  options: readonly ResponsibleOption[];
  onChange: (userId: string) => void;
  className?: string;
}

/** Filtro «Responsable» de las bandejas; solo con AUDIT.VIEW_ACTORS (el API rechaza `createdBy` sin ese permiso). */
export function ResponsibleFilter({ value, options, onChange, className }: Props) {
  const canView = useCanViewActors();
  if (!canView) return null;
  return (
    <select className={className} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Filtrar por responsable">
      <option value="">Todos los responsables</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </select>
  );
}
