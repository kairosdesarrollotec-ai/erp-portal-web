import { useEffect, useId, useMemo, useState } from 'react';
import { getFirebaseAuth } from '../providers/firebase';
import {
  DESTINATION_ROUTE_LABELS,
  formatDestinationDisplay,
  formatDestinationDistance,
  listDestinations,
  type DestinationCatalogItem,
  type DestinationRouteType,
} from './destinations-client';

const OTHER_OPTION = '__OTHER__';

export interface DestinationSelection {
  destination: string;
  destinationId: string | null;
  isDirtRoad?: boolean;
  routeType?: DestinationRouteType;
  allowAllVehicles?: boolean;
}

export interface DestinationSelectorProps {
  id?: string;
  label?: string;
  companyId?: string | null;
  branchId?: string | null;
  idToken?: string;
  getIdToken?: () => Promise<string>;
  value: string;
  destinationId?: string | null;
  onChange: (selection: DestinationSelection) => void;
  disabled?: boolean;
  required?: boolean;
  ariaInvalid?: boolean;
  placeholder?: string;
  fieldClassName?: string;
  labelClassName?: string;
  inputClassName?: string;
  selectClassName?: string;
  errorText?: string;
  errorClassName?: string;
}

const normalize = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const formatOption = (item: DestinationCatalogItem) =>
  `${item.district} (${item.province}) — ${formatDestinationDistance(item.distanceKm)} · ${DESTINATION_ROUTE_LABELS[item.routeType]}`;

export function DestinationSelector(props: DestinationSelectorProps) {
  const {
    id, label = 'Destino del viaje', companyId, branchId, idToken, getIdToken,
    value, destinationId, onChange, disabled = false, required = false, ariaInvalid,
    placeholder = 'Ej. Huanta, Vilcashuamán, Cusco',
    fieldClassName, labelClassName, inputClassName, selectClassName, errorText, errorClassName,
  } = props;
  const autoId = useId();
  const inputId = id ?? autoId;
  const [items, setItems] = useState<DestinationCatalogItem[]>([]);
  const [provinces, setProvinces] = useState<string[]>([]);
  const [selectedProvince, setSelectedProvince] = useState('');
  const [search, setSearch] = useState('');
  const [manualFreeText, setManualFreeText] = useState(false);
  // Mientras carga el catálogo no se muestra el texto libre (evita el parpadeo del campo de texto antes del selector).
  const [catalogLoading, setCatalogLoading] = useState(Boolean(companyId && branchId));

  useEffect(() => {
    if (!companyId || !branchId) return;
    const controller = new AbortController();
    let active = true;
    (async () => {
      try {
        const token = idToken || (getIdToken ? await getIdToken() : await getFirebaseAuth()?.currentUser?.getIdToken());
        if (!token) return;
        if (!active) return;
        const res = await listDestinations(token, { companyId, branchId }, controller.signal);
        if (!active) return;
        setItems(res.items);
        setProvinces(res.provinces);
      } catch {
        // Degrada limpiamente a texto libre si falla offline o durante carga.
      } finally {
        if (active) setCatalogLoading(false);
      }
    })();
    return () => { active = false; controller.abort(); };
  }, [companyId, branchId, idToken, getIdToken]);

  const matchedItem = useMemo(() => {
    if (items.length === 0) return null;
    if (destinationId) {
      const byId = items.find((i) => i.id === destinationId);
      if (byId) return byId;
    }
    const trimmed = value.trim().toLowerCase();
    return trimmed ? (items.find((i) => formatDestinationDisplay(i).toLowerCase() === trimmed) ?? null) : null;
  }, [items, destinationId, value]);

  const filteredItems = useMemo(() => {
    const q = normalize(search);
    return items.filter((item) => {
      if (selectedProvince && item.province !== selectedProvince) return false;
      return !q || normalize(item.district).includes(q) || normalize(item.province).includes(q);
    });
  }, [items, selectedProvince, search]);

  const isLegacyFreeText = items.length > 0 && !matchedItem && value.trim().length > 0;
  const showFreeText = items.length === 0 || manualFreeText || isLegacyFreeText;
  const controlClass = selectClassName ?? inputClassName;

  function handleSelectChange(nextVal: string) {
    if (nextVal === OTHER_OPTION) {
      setManualFreeText(true);
      onChange({ destination: matchedItem ? '' : value, destinationId: null });
      return;
    }
    if (!nextVal) {
      setManualFreeText(false);
      // Al limpiar el destino también se desmarca la trocha que había puesto el destino anterior.
      onChange({ destination: '', destinationId: null, isDirtRoad: false });
      return;
    }
    const item = items.find((i) => i.id === nextVal);
    if (!item) return;
    setManualFreeText(false);
    setSelectedProvince(item.province);
    onChange({
      destination: formatDestinationDisplay(item),
      destinationId: item.id,
      isDirtRoad: item.routeType !== 'PISTA' && !item.allowAllVehicles,
      routeType: item.routeType,
      allowAllVehicles: item.allowAllVehicles,
    });
  }

  return (
    <div className={fieldClassName} data-testid="destination-selector">
      {items.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', marginBottom: '0.35rem' }}>
          <select className={controlClass} aria-label="Provincia" value={selectedProvince} onChange={(e) => setSelectedProvince(e.target.value)} disabled={disabled}>
            <option value="">Todas las provincias</option>
            {provinces.map((prov) => <option key={prov} value={prov}>{prov}</option>)}
          </select>
          <input type="search" className={inputClassName} aria-label="Buscar destino" placeholder="Buscar distrito o provincia…" value={search} onChange={(e) => setSearch(e.target.value)} disabled={disabled} />
        </div>
      )}

      {catalogLoading && items.length === 0 ? (
        <label htmlFor={inputId} className={fieldClassName}>
          <span className={labelClassName}>{label}</span>
          <select id={inputId} className={controlClass} disabled value="" aria-busy="true" data-testid="destination-loading">
            <option value="">Cargando destinos…</option>
          </select>
        </label>
      ) : items.length > 0 && !showFreeText ? (
        <label htmlFor={inputId} className={fieldClassName}>
          <span className={labelClassName}>{label}</span>
          <select id={inputId} className={controlClass} value={matchedItem?.id ?? ''} onChange={(e) => handleSelectChange(e.target.value)} disabled={disabled} required={required} aria-invalid={ariaInvalid}>
            <option value="">Selecciona un distrito…</option>
            {filteredItems.map((item) => <option key={item.id} value={item.id}>{formatOption(item)}</option>)}
            <option value={OTHER_OPTION}>Otro (texto libre)</option>
          </select>
        </label>
      ) : (
        <>
          {items.length > 0 && (
            <select className={controlClass} aria-label="Catálogo de destinos" value={OTHER_OPTION} onChange={(e) => handleSelectChange(e.target.value)} disabled={disabled} style={{ marginBottom: '0.35rem' }}>
              <option value={OTHER_OPTION}>Otro (texto libre)</option>
              {filteredItems.map((item) => <option key={item.id} value={item.id}>{formatOption(item)}</option>)}
            </select>
          )}
          <label htmlFor={inputId} className={fieldClassName}>
            <span className={labelClassName}>{label}</span>
            <input id={inputId} type="text" className={inputClassName} placeholder={placeholder} value={value} onChange={(e) => onChange({ destination: e.target.value, destinationId: null })} disabled={disabled} required={required} aria-invalid={ariaInvalid} />
          </label>
        </>
      )}

      {matchedItem && !showFreeText && (
        <span style={{ fontSize: 12, color: 'var(--color-ink-muted, #6b7280)' }} data-testid="destination-meta">
          {formatDestinationDistance(matchedItem.distanceKm)} · {DESTINATION_ROUTE_LABELS[matchedItem.routeType]}
          {matchedItem.routeType !== 'PISTA' && !matchedItem.allowAllVehicles ? ' · Requiere vehículo apto para trocha' : ''}
        </span>
      )}
      {errorText && <span className={errorClassName}>{errorText}</span>}
    </div>
  );
}
