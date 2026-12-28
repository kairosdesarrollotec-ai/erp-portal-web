import { useState } from 'react';
import { Search, Car, Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useFleetList, type VehicleFormData } from './useFleetList';
import { NewVehicleModal } from './NewVehicleModal';
import { CorrectPlateModal } from './CorrectPlateModal';
import { useReservationDepositAmount } from './useReservationDepositAmount';
import { useCanViewActors } from '../shared/actors/useCanViewActors';
import { RegisteredByCells, RegisteredByHeaders, type WithRegisteredBy } from '../shared/actors/RegisteredByCells';
import { OperationalRemindersModal } from './operational-formats/OperationalRemindersModal';
import { AppHeader } from '../shared/AppHeader';
import { useRolePermissions } from '../shared/useRolePermissions';
import { Button, EmptyState } from '../../design-system';
import type { FleetVehicle, VehicleStatus } from './fleet-client';
import { readDocumentsStatus, type VehicleDocumentsStatus } from './vehicle-documents-client';
import styles from './FleetListScreen.module.css';
import { formatOperationalBlockReason, getFiviRowLabel, type FiviStatusFields } from './fleet-operational-block';
import { formatTransmissionLabel } from './vehicle-transmission';
import { formatVehicleCategoryLabel } from './vehicle-categories';

const DOCUMENTS_TAGS: Partial<Record<VehicleDocumentsStatus, { label: string; className: 'docTagDanger' | 'docTagWarn' | 'docTagMuted' }>> = {
  VENCIDO: { label: 'Documento vencido', className: 'docTagDanger' },
  POR_VENCER: { label: 'Documento por vencer', className: 'docTagWarn' },
  INCOMPLETO: { label: 'Documentos incompletos', className: 'docTagMuted' },
};

const STATUS_LABELS: Record<VehicleStatus, string> = {
  AVAILABLE: 'Disponible',
  RENTED: 'Alquilado',
  MAINTENANCE: 'Mantenimiento',
  OUT_OF_SERVICE: 'Fuera de Servicio',
};

const STATUS_CLASSES: Record<VehicleStatus, string> = {
  AVAILABLE: styles.statusAvailable,
  RENTED: styles.statusRented,
  MAINTENANCE: styles.statusMaintenance,
  OUT_OF_SERVICE: styles.statusOutOfService,
};

export function FleetListScreen() {
  const navigate = useNavigate();
  const { can } = useRolePermissions();
  const canWrite = can('FLEET', 'WRITE');
  const canCorrectPlate = can('FLEET', 'CORRECT_PLATE');
  const canManageThirdPath = can('FLEET', 'MANAGE_THIRD_PATH');
  const canViewActors = useCanViewActors();
  const {
    state,
    vehicles,
    total,
    context,
    search,
    setSearch,
    statusFilter,
    setStatusFilter,
    creating,
    createError,
    setCreateError,
    updatingId,
    addVehicle,
    changeStatus,
    editingVehicle,
    setEditingVehicle,
    editSubmitting,
    editError,
    setEditError,
    editVehicle,
    deactivateVehicle,
    reload,
  } = useFleetList();

  const [modalOpen, setModalOpen] = useState(false);
  const [correctingPlateVehicle, setCorrectingPlateVehicle] = useState<FleetVehicle | null>(null);
  const [remindersModalOpen, setRemindersModalOpen] = useState(false);
  const [deactivatingConfirmId, setDeactivatingConfirmId] = useState<string | null>(null);
  const [deactivatingId, setDeactivatingId] = useState<string | null>(null);
  const reservationDepositAmount = useReservationDepositAmount(context);
  const canRegisterOperationalFormat = can('FLEET', 'REGISTER_VEHICLE_OPERATIONAL_FORMAT') || canWrite;

  function openEditModal(vehicle: FleetVehicle) {
    setEditingVehicle(vehicle);
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditingVehicle(null);
  }

  async function handleModalSubmit(data: VehicleFormData): Promise<boolean> {
    if (editingVehicle) {
      return editVehicle(editingVehicle.id, data);
    }
    return addVehicle(data);
  }

  async function handleConfirmDeactivate(vehicleId: string) {
    setDeactivatingId(vehicleId);
    try {
      await deactivateVehicle(vehicleId);
    } finally {
      setDeactivatingId(null);
      setDeactivatingConfirmId(null);
    }
  }

  return (
    <main className={styles.wrapper}>
      <AppHeader
        pageTitle="Flota Vehicular"
        actions={
          context ? (
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <button
                type="button"
                style={{
                  background: '#f3f4f6',
                  color: '#374151',
                  border: '1px solid #d1d5db',
                  padding: '0.5rem 0.85rem',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
                onClick={() => setRemindersModalOpen(true)}
                data-testid="btn-open-reminders-modal"
              >
                Recordatorios de Inspección
              </button>
              {canWrite && (
                <button
                  type="button"
                  className={styles.newButton}
                  onClick={() => setModalOpen(true)}
                >
                  + Nuevo Vehículo
                </button>
              )}
            </div>
          ) : undefined
        }
      />

      <div className={styles.content}>
        <div className={styles.filters}>
          <div className={styles.filterGroup}>
            <div className={styles.searchWrapper}>
              <Search size={16} className={styles.searchIcon} aria-hidden="true" />
              <input
                type="text"
                className={styles.filterInput}
                placeholder="Buscar por placa, marca o modelo…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Buscar vehículos"
              />
            </div>

            <select
              className={styles.statusSelect}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as VehicleStatus | 'ALL')}
              aria-label="Filtrar por estado"
            >
              <option value="ALL">Todos los estados</option>
              <option value="AVAILABLE">Disponible</option>
              <option value="RENTED">Alquilado</option>
              <option value="MAINTENANCE">Mantenimiento</option>
              <option value="OUT_OF_SERVICE">Fuera de Servicio</option>
            </select>
          </div>

          {state === 'READY' && (
            <span className={styles.countText}>
              {total} {total === 1 ? 'vehículo en flota' : 'vehículos en flota'}
            </span>
          )}
        </div>

        {state === 'LOADING' && <p className={styles.statusText}>Cargando flota vehicular…</p>}

        {state === 'FORBIDDEN' && (
          <p className={styles.statusText}>
            No tienes permisos para ver la flota de esta sede o empresa.
          </p>
        )}

        {state === 'RECOVERABLE_ERROR' && (
          <div className={styles.statusText}>
            <p>No pudimos cargar el catálogo de flota vehicular.</p>
            <button type="button" className={styles.retryButton} onClick={() => void reload()}>
              Reintentar
            </button>
          </div>
        )}

        {state === 'EMPTY' && (
          <EmptyState
            icon={<Car size={28} />}
            title={
              search.trim() || statusFilter !== 'ALL'
                ? 'No se encontraron vehículos'
                : 'Sin vehículos registrados'
            }
            description={
              search.trim() || statusFilter !== 'ALL'
                ? 'No se encontraron vehículos que coincidan con los filtros aplicados.'
                : 'Todavía no hay vehículos registrados en la flota de esta empresa.'
            }
            action={
              search.trim() || statusFilter !== 'ALL' ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('ALL');
                  }}
                >
                  Limpiar filtros
                </Button>
              ) : context && canWrite ? (
                <Button type="button" variant="primary" size="sm" onClick={() => setModalOpen(true)}>
                  <Plus size={16} aria-hidden="true" />
                  Nuevo Vehículo
                </Button>
              ) : undefined
            }
          />
        )}

        {state === 'READY' && (
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Placa</th>
                  <th>Vehículo</th>
                  <th>Categoría</th>
                  <th>Tarifa diaria</th>
                  <th>Estado</th>
                  <th>Estado manual</th>
                  <RegisteredByHeaders visible={canViewActors} />
                  <th>
                    <span className={styles.srOnly}>Acciones del vehículo</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {vehicles.map((v) => (
                  <tr key={v.id}>
                    <td data-label="Placa">
                      <span className={styles.plateBadge}>{v.plate}</span>
                    </td>
                    <td data-label="Vehículo">
                      <span className={styles.vehicleTitle}>
                        {v.brand} {v.model}
                      </span>
                      <div className={styles.textMuted}>
                        {v.year ? `${v.year} • ` : ''}
                        {v.color || 'Color no especificado'}
                      </div>
                      {v.passengerCapacity == null && (
                        <div>
                          <span className={styles.missingCapacity} data-testid={`missing-capacity-${v.id}`}>
                            Falta registrar la capacidad
                          </span>
                          {canWrite && v.status !== 'OUT_OF_SERVICE' && (
                            <button
                              type="button"
                              className={styles.linkButton}
                              onClick={() => openEditModal(v)}
                              aria-label={`Completar capacidad de ${v.plate}`}
                            >
                              Completar
                            </button>
                          )}
                        </div>
                      )}
                      {(v.fuelMaxLinesMissing === true || v.fuelMaxLines == null) && (
                        <div>
                          <span className={styles.missingCapacity} data-testid={`missing-fuel-max-lines-${v.id}`}>
                            Falta el máximo de líneas de combustible
                          </span>
                          {canWrite && v.status !== 'OUT_OF_SERVICE' && (
                            <button
                              type="button"
                              className={styles.linkButton}
                              onClick={() => openEditModal(v)}
                              aria-label={`Completar máximo de líneas de ${v.plate}`}
                            >
                              Completar
                            </button>
                          )}
                        </div>
                      )}
                      {v.rateNormal == null && v.dailyRate == null && (
                        <div>
                          <span className={styles.missingCapacity} data-testid={`missing-rate-normal-${v.id}`}>
                            Falta tarifa del plan Normal
                          </span>
                        </div>
                      )}
                      {v.ratePlus == null && (
                        <div>
                          <span className={styles.missingCapacity} data-testid={`missing-rate-plus-${v.id}`}>
                            Falta tarifa del plan Plus
                          </span>
                        </div>
                      )}
                      {v.rateLibre == null && (
                        <div>
                          <span className={styles.missingCapacity} data-testid={`missing-rate-libre-${v.id}`}>
                            Falta tarifa del plan Libre
                          </span>
                        </div>
                      )}
                    </td>
                    <td data-label="Categoría">
                      <span className={styles.categoryBadge}>{formatVehicleCategoryLabel(v.category)}</span>
                      <div className={styles.textMuted} data-testid={`transmission-${v.id}`}>
                        {(v as Pick<FleetVehicle, 'transmission'>).transmission
                          ? formatTransmissionLabel((v as Pick<FleetVehicle, 'transmission'>).transmission)
                          : 'Transmisión sin registrar'}
                      </div>
                    </td>
                    <td data-label="Tarifa diaria">
                      {v.dailyRate != null ? (
                        <span className={styles.dailyRate}>S/ {Number(v.dailyRate).toFixed(2)}</span>
                      ) : (
                        <span className={styles.textMuted}>—</span>
                      )}
                    </td>
                    <td data-label="Estado">
                      {v.status === 'AVAILABLE' && v.operationalAvailable === false ? (
                        <span
                          className={`${styles.statusPill} ${styles.statusBlocked}`}
                          data-testid={`vehicle-availability-${v.id}`}
                          data-availability="blocked"
                          title={v.operationalBlockReason ?? 'Observación operativa pendiente'}
                        >
                          {formatOperationalBlockReason(v.operationalBlockReason)}
                        </span>
                      ) : (
                        <span
                          className={`${styles.statusPill} ${STATUS_CLASSES[v.status] || ''}`}
                          data-testid={`vehicle-availability-${v.id}`}
                          data-availability={v.status === 'AVAILABLE' ? 'available' : 'other'}
                        >
                          {STATUS_LABELS[v.status] || v.status}
                        </span>
                      )}
                      {(() => {
                        const fiviLabel = getFiviRowLabel((v as FiviStatusFields).fiviStatus);
                        // Si ya se muestra el bloqueo operativo con el mismo motivo, no duplicar la etiqueta.
                        const showFiviLabel =
                          fiviLabel &&
                          !(v.status === 'AVAILABLE' && v.operationalAvailable === false && (v as FiviStatusFields).fiviStatus === 'VENCIDO' && /fivi/i.test(v.operationalBlockReason ?? ''));
                        const docs = readDocumentsStatus(v);
                        const tag = docs ? DOCUMENTS_TAGS[docs] : null;
                        return (
                          <>
                            {showFiviLabel && (
                              <span
                                className={styles.statusBlocked}
                                role="status"
                                data-testid={`fivi-label-${v.id}`}
                                title={fiviLabel}
                              >
                                {fiviLabel}
                              </span>
                            )}
                            {tag && (
                              <span className={`${styles.docTag} ${styles[tag.className]}`} data-testid={`documents-status-${v.id}`}>
                                {tag.label}
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </td>
                    <td data-label="Estado manual">
                      <select
                        className={styles.quickStatusSelect}
                        value={v.status}
                        disabled={updatingId === v.id || !canWrite}
                        onChange={(e) => void changeStatus(v.id, e.target.value as VehicleStatus)}
                        aria-label={`Cambiar estado de ${v.plate}`}
                      >
                        <option value="AVAILABLE">Disponible</option>
                        <option value="RENTED">Alquilado</option>
                        <option value="MAINTENANCE">Mantenimiento</option>
                        <option value="OUT_OF_SERVICE">Fuera de Servicio</option>
                      </select>
                      {v.status === 'AVAILABLE' && v.operationalAvailable === false && (
                        <span
                          className={styles.manualStatusNote}
                          data-testid={`manual-status-note-${v.id}`}
                          title={formatOperationalBlockReason(v.operationalBlockReason)}
                        >
                          Bloqueado para alquilar (ver Estado)
                        </span>
                      )}
                    </td>
                    <RegisteredByCells visible={canViewActors} item={v as typeof v & WithRegisteredBy} />
                    <td data-label="Acciones">
                      {canWrite && v.status !== 'OUT_OF_SERVICE' && deactivatingConfirmId === v.id ? (
                        <span className={styles.confirmGroup}>
                          <button
                            type="button"
                            className={styles.dangerButton}
                            disabled={deactivatingId === v.id}
                            onClick={() => void handleConfirmDeactivate(v.id)}
                          >
                            {deactivatingId === v.id ? 'Dando de baja…' : 'Confirmar baja'}
                          </button>
                          <button
                            type="button"
                            className={styles.linkButton}
                            onClick={() => setDeactivatingConfirmId(null)}
                          >
                            Volver
                          </button>
                        </span>
                      ) : (
                        <span className={styles.rowActions}>
                          <button
                            type="button"
                            className={styles.linkButton}
                            onClick={() =>
                              navigate(`/flota/${v.id}`, {
                                state: context ?? undefined,
                              })
                            }
                            aria-label={`Ver detalle de ${v.plate}`}
                          >
                            Ver detalle
                          </button>
                          {canWrite && v.status !== 'OUT_OF_SERVICE' && (
                            <>
                              <button
                                type="button"
                                className={styles.linkButton}
                                onClick={() => openEditModal(v)}
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                className={styles.dangerLink}
                                onClick={() => setDeactivatingConfirmId(v.id)}
                              >
                                Dar de baja
                              </button>
                            </>
                          )}
                          {canCorrectPlate && v.status !== 'OUT_OF_SERVICE' && (
                            <button
                              type="button"
                              className={styles.linkButton}
                              onClick={() => setCorrectingPlateVehicle(v)}
                              aria-label={`Corregir placa de ${v.plate}`}
                            >
                              Corregir placa
                            </button>
                          )}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <NewVehicleModal
        isOpen={modalOpen}
        onClose={closeModal}
        onSubmit={handleModalSubmit}
        isSubmitting={editingVehicle ? editSubmitting : creating}
        errorMessage={editingVehicle ? editError : createError}
        onClearError={() => (editingVehicle ? setEditError(null) : setCreateError(null))}
        vehicle={editingVehicle}
        canManageThirdPath={canManageThirdPath}
        reservationDepositAmount={reservationDepositAmount}
        onCorrectPlate={
          canCorrectPlate && editingVehicle
            ? (v) => {
                closeModal();
                setCorrectingPlateVehicle(v);
              }
            : undefined
        }
      />

      {context && (
        <CorrectPlateModal
          isOpen={correctingPlateVehicle !== null && canCorrectPlate}
          vehicle={correctingPlateVehicle}
          companyId={context.companyId}
          branchId={context.branchId}
          onClose={() => setCorrectingPlateVehicle(null)}
          onSuccess={async () => {
            await reload();
          }}
        />
      )}

      {context && (
        <OperationalRemindersModal
          isOpen={remindersModalOpen}
          onClose={() => setRemindersModalOpen(false)}
          companyId={context.companyId}
          branchId={context.branchId}
          canRegister={canRegisterOperationalFormat}
        />
      )}
    </main>
  );
}
