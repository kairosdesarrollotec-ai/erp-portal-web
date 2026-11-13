import styles from './VehicleDetailTabs.module.css';

export type VehicleTab = 'ficha' | 'gastos';

interface Props {
  active: VehicleTab;
  onChange: (tab: VehicleTab) => void;
}

/** Pestañas de la ficha del vehículo: «Ficha» (contenido actual) y «Gastos» (solo con EXPENSE.READ). */
export function VehicleDetailTabs({ active, onChange }: Props) {
  return (
    <div className={styles.tabBar} role="tablist" aria-label="Secciones del vehículo">
      <button type="button" role="tab" id="vehicle-tab-ficha" aria-selected={active === 'ficha'} aria-controls="vehicle-panel-ficha" className={`${styles.tab} ${active === 'ficha' ? styles.tabActive : ''}`} onClick={() => onChange('ficha')}>
        Ficha
      </button>
      <button type="button" role="tab" id="vehicle-tab-gastos" aria-selected={active === 'gastos'} aria-controls="vehicle-panel-gastos" className={`${styles.tab} ${active === 'gastos' ? styles.tabActive : ''}`} onClick={() => onChange('gastos')}>
        Gastos
      </button>
    </div>
  );
}
