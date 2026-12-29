/**
 * EXP-01 — Expediente Digital del Alquiler.
 *
 * Muestra las 9 secciones consolidadas del expediente según contrato OpenAPI rentals.yaml.
 * Permiso requerido: RENTAL.VIEW_FILE.
 * Sistema de diseño: Clarity Royal (tokens --color-* y --space-*, EmptyState canónico).
 */
import { useEffect, useState, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Printer, ArrowLeft, AlertTriangle, FileText } from 'lucide-react';
import { Button, LoadingState, EmptyState } from '../../design-system';
import { AppHeader } from '../shared/AppHeader';
import { usePermissions } from '../shared/usePermissions';
import { useWorkContextForRentals } from './useWorkContextForRentals';
import { getRentalFile, listRentalEvidence, RentalApiError, type RentalEvidenceResponse, type RentalFileResponse } from './rentals-client';
import { getFirebaseAuth } from '../providers/firebase';
import { formatLimaDateTime, limaToday } from '../shared/lima-time';
import { formatPen } from './guarantee-breakdown';
import { ContractNumberPanel } from './ContractNumberPanel';
import { useContractNumbering } from './useContractNumbering';
import { resolveRentalLiquidation } from './rental-liquidation';
import { RentalFileReniecRows, RentalFileStep3Attachments } from './RentalFileIdentity';
import { RentalFileInspectionEvidence } from './RentalFileInspectionEvidence';
import { ActorLabel } from '../shared/actors/ActorLabel';
import {
  formatPaymentMethod,
  isNotaryBiometricNotApplicable,
  isSafeHttpUrl,
} from './rental-file-formatters';
import { formatRentalChargeBreakdown, type RentalChargeBreakdownLine } from './rental-charge-breakdown';
import { formatVehicleCategoryLabel } from '../fleet/vehicle-categories';
import styles from './RentalFileScreen.module.css';

function displayValue(val: unknown, fallback = 'No registrado'): string {
  if (val === null || val === undefined || val === '') return fallback;
  return String(val);
}

function displayPen(val: number | null | undefined, fallback = 'No registrado'): string {
  if (val === null || val === undefined) return fallback;
  return formatPen(val);
}

function displayDateTime(val: string | null | undefined, fallback = 'No registrado'): string {
  if (!val) return fallback;
  return formatLimaDateTime(val);
}

function displayBoolean(val: boolean | null | undefined, trueLabel = 'Sí', falseLabel = 'No', fallback = 'No registrado'): string {
  if (val === true) return trueLabel;
  if (val === false) return falseLabel;
  return fallback;
}

export function RentalFileScreen() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { context, loading: contextLoading } = useWorkContextForRentals();
  const { can, ready: permissionsReady } = usePermissions();

  const [file, setFile] = useState<RentalFileResponse | null>(null);
  const [deliveryEvidence, setDeliveryEvidence] = useState<RentalEvidenceResponse[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [reloadSeq, setReloadSeq] = useState(0);

  const canViewFile = can('RENTAL', 'VIEW_FILE');

  const getIdToken = useCallback(async () => {
    const user = getFirebaseAuth().currentUser;
    if (!user) throw new Error('Sesión no disponible');
    return user.getIdToken();
  }, []);
  // REQ-VR-23 + WT1: correlativo y documento del contrato (disponible desde el expediente incluso sin firma digital).
  const contractNumbering = useContractNumbering({
    rentalId: id ?? '',
    context,
    getIdToken,
    enabled: !!id && !!file,
  });

  const reload = useCallback(() => {
    setLoading(true);
    setErrorStatus(null);
    setErrorMessage(null);
    setReloadSeq((s) => s + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;

    if (!context || !id || !permissionsReady || !canViewFile) return;
    const { companyId, branchId } = context;
    const rentalId = id;

    async function fetchFile() {
      try {
        const user = getFirebaseAuth().currentUser;
        if (!user) {
          if (!cancelled) {
            setErrorMessage('Sesión no disponible');
            setLoading(false);
          }
          return;
        }
        const idToken = await user.getIdToken();
        const [res, evList] = await Promise.all([
          getRentalFile(idToken, rentalId, companyId, branchId),
          listRentalEvidence(idToken, rentalId, companyId, branchId).catch(() => null),
        ]);
        if (!cancelled) {
          setFile(res);
          setDeliveryEvidence(Array.isArray(evList) ? evList : null);
          setLoading(false);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          if (err instanceof RentalApiError) {
            setErrorStatus(err.status);
          } else {
            setErrorMessage('Error al cargar el expediente digital');
          }
          setLoading(false);
        }
      }
    }

    void fetchFile();
    return () => {
      cancelled = true;
    };
  }, [id, context, permissionsReady, canViewFile, reloadSeq]);

  if (permissionsReady && !canViewFile) {
    return (
      <main className={styles.wrapper}>
        <AppHeader pageTitle="Expediente digital" />
        <div className={styles.content}>
          <EmptyState
            icon={<FileText size={28} />}
            title="Acceso restringido"
            description="No tienes permiso para consultar el expediente digital (RENTAL.VIEW_FILE requerido)."
            action={
              <Button type="button" variant="secondary" onClick={() => navigate('/alquileres')}>
                Volver a alquileres
              </Button>
            }
          />
        </div>
      </main>
    );
  }

  if (contextLoading || (loading && !errorStatus && !errorMessage)) {
    return (
      <main className={styles.wrapper}>
        <AppHeader pageTitle="Expediente digital" />
        <div className={styles.content}>
          <LoadingState message="Cargando expediente digital del alquiler…" />
        </div>
      </main>
    );
  }

  if (errorStatus === 403) {
    return (
      <main className={styles.wrapper}>
        <AppHeader pageTitle="Expediente digital" />
        <div className={styles.content}>
          <EmptyState
            icon={<AlertTriangle size={28} />}
            title="Acceso restringido"
            description="No tienes permiso para ver este expediente en tu empresa y sede."
            action={
              <Button type="button" variant="secondary" onClick={() => navigate('/alquileres')}>
                Volver a alquileres
              </Button>
            }
          />
        </div>
      </main>
    );
  }

  if (errorStatus === 404) {
    return (
      <main className={styles.wrapper}>
        <AppHeader pageTitle="Expediente digital" />
        <div className={styles.content}>
          <EmptyState
            icon={<FileText size={28} />}
            title="Expediente no encontrado"
            description="El expediente de alquiler solicitado no existe o fue eliminado."
            action={
              <Button type="button" variant="secondary" onClick={() => navigate('/alquileres')}>
                Volver a alquileres
              </Button>
            }
          />
        </div>
      </main>
    );
  }

  if (errorMessage || !file) {
    return (
      <main className={styles.wrapper}>
        <AppHeader pageTitle="Expediente digital" />
        <div className={styles.content}>
          <EmptyState
            icon={<AlertTriangle size={28} />}
            title="Error al cargar expediente"
            description={errorMessage ?? 'Ocurrió un error inesperado al recuperar el expediente.'}
            action={
              <Button type="button" variant="primary" onClick={reload}>
                Reintentar
              </Button>
            }
          />
        </div>
      </main>
    );
  }

  const isCompanyDriver = file.costs.companyDriverDailyRate != null;
  const rentPayment = file.payments.rental ?? file.rentPayment ?? null;
  const hasRentPayment = rentPayment?.amount != null;
  const contractNumber =
    file.contract.contractNumber ?? file.contractNumber ?? contractNumbering.entry?.correlativeNumber ?? null;
  const notaryBiometricNotApplicable = isNotaryBiometricNotApplicable({
    notaryBiometricStatus: file.notaryBiometricStatus ?? file.verifications.notaryBiometric?.status,
    notaryBiometricVerified: file.verifications.notaryBiometric?.verified,
    reniecIdentityMode: file.verifications.reniec?.identityMode,
    reniecStatus: file.verifications.reniec?.status,
  });
  const alcoholTestedAt = file.verifications.alcoholTest?.testedAt ?? file.alcoholTestedAt;
  const alcoholTestedByEmail = file.verifications.alcoholTest?.testedByEmail ?? file.alcoholTestedByEmail;
  const alcoholTestedByName = file.verifications.alcoholTest?.testedByName ?? file.alcoholTestedByName;
  const alcoholTestedByFallback = file.verifications.alcoholTest?.testedBy ?? file.alcoholTestedById;
  const rentalVerifiedByFallback = file.verifiedBy ?? file.verifiedById;
  const liquidation = resolveRentalLiquidation(file);
  const percentageDisplay =
    file.completeness.percentage <= 1
      ? `${Math.round(file.completeness.percentage * 100)}%`
      : `${Math.round(file.completeness.percentage)}%`;

  return (
    <main className={styles.wrapper}>
      <div className={styles.noPrint}>
        <AppHeader pageTitle={`Expediente ${file.fileCode ?? file.code ?? ''}`} />
      </div>

      <div className={styles.content}>
        {/* Membrete oficial de impresión */}
        <div className={styles.printHeader} aria-hidden="true">
          <p className={styles.printBrand}>KAIROS ERP · {context?.companyName} — Sede {context?.branchName}</p>
          <p className={styles.printMeta}>
            Expediente Digital de Alquiler · Código: {file.fileCode ?? file.code ?? 'Sin código'} · Fecha de emisión:{' '}
            {displayDateTime(limaToday())}
          </p>
        </div>

        {/* Cabecera del expediente */}
        <div className={styles.headerBar}>
          <div className={styles.headerInfo}>
            <div className={styles.titleRow}>
              <h1 className={styles.pageTitle}>
                Expediente {file.fileCode ?? file.code ?? 'Sin código'}
              </h1>
              <span
                className={`${styles.statusBadge} ${
                  file.status === 'ACTIVE'
                    ? styles.statusBadgeActive
                    : file.status === 'CLOSED'
                    ? styles.statusBadgeClosed
                    : ''
                }`}
              >
                {file.status}
              </span>
            </div>
            <p className={styles.subtitle}>
              Cliente: {file.client.name} · Vehículo: {file.vehicle.brand} {file.vehicle.model} ({file.vehicle.plate})
            </p>
          </div>

          <div className={styles.headerActions}>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => navigate(-1)}
              className={styles.noPrint}
            >
              <ArrowLeft size={16} aria-hidden="true" />
              Volver
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => window.print()}
              className={styles.noPrint}
              aria-label="Imprimir expediente digital"
            >
              <Printer size={16} aria-hidden="true" />
              Imprimir
            </Button>
          </div>
        </div>

        {/* Aviso de límite de firmas en URLs de lectura */}
        {file.signedLinksLimited && (
          <div className={styles.warningAlert} role="alert">
            <AlertTriangle size={18} aria-hidden="true" />
            <span>Algunos enlaces no están firmados; vuelve a abrir el expediente</span>
          </div>
        )}

        {/* Panel superior de completitud */}
        <section className={styles.completenessCard} aria-labelledby="completeness-title">
          <div className={styles.completenessHeader}>
            <h2 id="completeness-title" className={styles.completenessTitle}>
              Completitud del expediente
            </h2>
            <span className={styles.completenessScore}>
              {file.completeness.presentCount} de {file.completeness.requiredCount} ({percentageDisplay})
            </span>
          </div>

          <div className={styles.progressBarTrack} aria-hidden="true">
            <div
              className={styles.progressBarFill}
              style={{ width: `${Math.min(100, file.completeness.percentage <= 1 ? file.completeness.percentage * 100 : file.completeness.percentage)}%` }}
            />
          </div>

          <ul className={styles.completenessGrid} aria-label="Elementos de completitud">
            {file.completeness.items.map((item) => {
              const isGuarantee = item.key === 'GUARANTEE_PAYMENT' || item.key === 'DEPOSIT';
              const isRentPaymentItem = item.key === 'RENT_PAYMENT' || item.key === 'RENTAL_PAYMENT';
              const effectiveStatus =
                isGuarantee && isCompanyDriver
                  ? 'NOT_APPLICABLE'
                  : isRentPaymentItem && hasRentPayment
                    ? 'PRESENT'
                    : item.status;
              const statusLabel =
                effectiveStatus === 'PRESENT'
                  ? 'Presente'
                  : effectiveStatus === 'MISSING'
                  ? 'Falta'
                  : 'No aplica';

              const tagClass =
                effectiveStatus === 'PRESENT'
                  ? styles.tagPresent
                  : effectiveStatus === 'MISSING'
                  ? styles.tagMissing
                  : styles.tagNotApplicable;

              return (
                <li key={item.key} className={styles.completenessItem}>
                  <span className={styles.completenessItemLabel}>{item.label}</span>
                  <span className={tagClass}>{statusLabel}</span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* 9 Secciones consolidadas */}
        <div className={styles.sectionsList}>
          {/* 1. Datos del alquiler */}
          <section className={styles.section} aria-labelledby="sec-rental-title">
            <h2 id="sec-rental-title" className={styles.sectionTitle}>
              1. Datos del alquiler
            </h2>
            <dl className={styles.dlGrid}>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Código de expediente</dt>
                <dd className={`${styles.dd} ${styles.ddHighlight}`}>
                  {displayValue(file.fileCode ?? file.code)}
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Estado del alquiler</dt>
                <dd className={styles.dd}>{displayValue(file.status)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Vehículo asignado</dt>
                <dd className={styles.dd}>
                  {file.vehicle.brand} {file.vehicle.model} ({file.vehicle.plate})
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Año del vehículo</dt>
                <dd className={styles.dd}>{displayValue(file.vehicle.year)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Categoría del vehículo</dt>
                <dd className={styles.dd}>
                  {file.vehicle.category ? formatVehicleCategoryLabel(file.vehicle.category) : displayValue(file.vehicle.category)}
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Estado del vehículo</dt>
                <dd className={styles.dd}>{displayValue(file.vehicle.status)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Plan de alquiler</dt>
                <dd className={styles.dd}>{file.plan.name} ({file.plan.type})</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Tarifa diaria pactada</dt>
                <dd className={styles.dd}>{displayPen(file.plan.dailyRate)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Kilometraje incluido</dt>
                <dd className={styles.dd}>
                  {file.plan.includedKmPerDay != null ? `${file.plan.includedKmPerDay} km/día` : 'Libre'}
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Fecha de inicio</dt>
                <dd className={styles.dd}>{displayDateTime(file.dates.startAt)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Devolución programada</dt>
                <dd className={styles.dd}>{displayDateTime(file.dates.scheduledReturnAt)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Devolución real</dt>
                <dd className={styles.dd}>{displayDateTime(file.dates.actualReturnAt)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Días pactados</dt>
                <dd className={styles.dd}>{file.dates.daysCount} día(s)</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Total alquiler pactado</dt>
                <dd className={styles.dd}>{displayPen(file.costs.rentalTotal)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Garantía pactada</dt>
                <dd className={styles.dd}>{displayPen(file.costs.depositAmount)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Tarifa chofer empresa</dt>
                <dd className={styles.dd}>
                  {file.costs.companyDriverDailyRate != null
                    ? displayPen(file.costs.companyDriverDailyRate)
                    : 'No aplica'}
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Servicio de aeropuerto</dt>
                <dd className={styles.dd}>{displayPen(file.costs.airportServiceAmount)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Descuentos manuales</dt>
                <dd className={styles.dd}>{displayPen(file.costs.manualDiscountsTotal)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Penalidad de combustible</dt>
                <dd className={styles.dd}>{displayPen(file.costs.fuelPenalty)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Mora por retraso</dt>
                <dd className={styles.dd}>{displayPen(file.costs.lateFee)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Monto devuelto al cliente</dt>
                <dd className={styles.dd} data-testid="file-refunded-amount">{displayPen(liquidation.refundedAmount)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Alquiler verificado por</dt>
                <dd className={styles.dd} data-testid="file-verified-by">
                  <ActorLabel
                    email={file.verifiedByEmail}
                    name={file.verifiedByName}
                    fallback={rentalVerifiedByFallback}
                    emptyLabel={rentalVerifiedByFallback ? 'Usuario no identificado' : 'No registrado'}
                  />
                </dd>
              </div>
              {file.verifiedAt && (
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Fecha de verificación del alquiler</dt>
                  <dd className={styles.dd}>{displayDateTime(file.verifiedAt)}</dd>
                </div>
              )}
            </dl>
          </section>

          {/* 2. Cliente y requisitos */}
          <section className={styles.section} aria-labelledby="sec-client-title">
            <h2 id="sec-client-title" className={styles.sectionTitle}>
              2. Cliente y requisitos
            </h2>
            <dl className={styles.dlGrid}>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Nombre del titular</dt>
                <dd className={styles.dd}>{displayValue(file.client.name)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Documento de identidad</dt>
                <dd className={styles.dd}>{file.client.documentType} {file.client.documentNumber}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Nacionalidad</dt>
                <dd className={styles.dd}>{displayValue(file.client.nationality)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Teléfono de contacto</dt>
                <dd className={styles.dd}>{displayValue(file.client.phone)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Correo electrónico</dt>
                <dd className={styles.dd}>{displayValue(file.client.email)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Dirección declarada</dt>
                <dd className={styles.dd}>{displayValue(file.client.address)}</dd>
              </div>
            </dl>

            <h3 className={styles.subSectionTitle}>Documentación requerida</h3>
            <div className={styles.tableContainer}>
              <table className={styles.table}>
                <caption className="sr-only">Documentación requerida del cliente</caption>
                <thead>
                  <tr>
                    <th scope="col">Requisito</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Documento</th>
                    <th scope="col">Verificado el</th>
                    <th scope="col">Verificado por</th>
                  </tr>
                </thead>
                <tbody>
                  {file.requirements.map((req) => {
                    const statusLabel =
                      req.status === 'PRESENT'
                        ? 'Presente'
                        : req.status === 'MISSING'
                        ? 'Falta'
                        : 'No aplica';

                    const tagClass =
                      req.status === 'PRESENT'
                        ? styles.tagPresent
                        : req.status === 'MISSING'
                        ? styles.tagMissing
                        : styles.tagNotApplicable;

                    return (
                      <tr key={req.code}>
                        <td>{req.label}</td>
                        <td>
                          <span className={tagClass}>{statusLabel}</span>
                        </td>
                        <td>
                          {isSafeHttpUrl(req.documentUrl) ? (
                            <a
                              href={req.documentUrl}
                              target="_blank"
                              rel="noreferrer noopener"
                              className={styles.link}
                            >
                              Ver documento
                            </a>
                          ) : (
                            'No registrado'
                          )}
                        </td>
                        <td>{displayDateTime(req.verifiedAt)}</td>
                        <td>
                          <ActorLabel
                            email={req.verifiedByEmail}
                            name={req.verifiedByName}
                            fallback={req.verifiedBy}
                            emptyLabel={req.verifiedBy ? 'Usuario no identificado' : 'No registrado'}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* 3. Verificaciones */}
          <section className={styles.section} aria-labelledby="sec-verifications-title">
            <h2 id="sec-verifications-title" className={styles.sectionTitle}>
              3. Verificaciones
            </h2>
            <dl className={styles.dlGrid}>
              <RentalFileReniecRows reniec={file.verifications.reniec} />
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Validación MTC / Récord</dt>
                <dd className={styles.dd}>
                  <span className={styles.tagNotApplicable}>No aplica</span> (fuera de MVP)
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Biometría notarial</dt>
                <dd className={styles.dd} data-testid="file-notary-biometric">
                  {notaryBiometricNotApplicable ? (
                    <span className={styles.tagNotApplicable}>No aplica</span>
                  ) : file.verifications.notaryBiometric?.verified ? (
                    <span className={styles.tagPresent}>Conforme</span>
                  ) : file.verifications.notaryBiometric?.verified === false ? (
                    <span className={styles.tagMissing}>No conforme</span>
                  ) : (
                    'No registrado'
                  )}
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Fecha biometría</dt>
                <dd className={styles.dd}>
                  {displayDateTime(file.verifications.notaryBiometric?.verifiedAt)}
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Verificador notarial</dt>
                <dd className={styles.dd}>
                  <ActorLabel
                    email={file.verifications.notaryBiometric?.verifiedByEmail}
                    name={file.verifications.notaryBiometric?.verifiedByName}
                    fallback={file.verifications.notaryBiometric?.verifiedBy}
                    emptyLabel={file.verifications.notaryBiometric?.verifiedBy ? 'Usuario no identificado' : 'No registrado'}
                  />
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>ID de transacción notarial</dt>
                <dd className={styles.dd}>
                  {displayValue(file.verifications.notaryBiometric?.transactionId)}
                </dd>
              </div>
              {context && id && <RentalFileStep3Attachments rentalId={id} companyId={context.companyId} branchId={context.branchId} />}
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Alcoholemia realizada</dt>
                <dd className={styles.dd}>
                  {displayBoolean(file.verifications.alcoholTest?.performed)}
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Resultado alcoholemia</dt>
                <dd className={styles.dd}>
                  {displayValue(file.verifications.alcoholTest?.result)}
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Fecha alcoholemia</dt>
                <dd className={styles.dd} data-testid="file-alcohol-tested-at">
                  {displayDateTime(alcoholTestedAt)}
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Evaluador alcoholemia</dt>
                <dd className={styles.dd} data-testid="file-alcohol-tested-by">
                  <ActorLabel
                    email={alcoholTestedByEmail}
                    name={alcoholTestedByName}
                    fallback={alcoholTestedByFallback}
                    emptyLabel={alcoholTestedByFallback ? 'Usuario no identificado' : 'No registrado'}
                  />
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Fotografía del test</dt>
                <dd className={styles.dd}>
                  {isSafeHttpUrl(file.verifications.alcoholTest?.photoUrl) ? (
                    <a
                      href={file.verifications.alcoholTest.photoUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className={styles.link}
                    >
                      Ver fotografía
                    </a>
                  ) : (
                    'No registrado'
                  )}
                </dd>
              </div>
              {isSafeHttpUrl(file.verifications.alcoholTest?.videoUrl) && (
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Video del alcoholímetro</dt>
                  <dd className={styles.dd}>
                    <a
                      href={file.verifications.alcoholTest.videoUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className={styles.link}
                    >
                      Ver video
                    </a>
                  </dd>
                </div>
              )}
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Notas alcoholemia</dt>
                <dd className={styles.dd}>
                  {displayValue(file.verifications.alcoholTest?.notes)}
                </dd>
              </div>
            </dl>
          </section>

          {/* 4. Contrato */}
          <section className={styles.section} aria-labelledby="sec-contract-title">
            <h2 id="sec-contract-title" className={styles.sectionTitle}>
              4. Contrato
            </h2>
            <ContractNumberPanel
              numbering={contractNumbering}
              metadata={{
                contractNumber: file.contract.contractNumber ?? file.contractNumber,
                contractStatus: file.contract.status ?? file.contractStatus,
                contractPrintCount: file.contract.printCount ?? file.contractPrintCount,
                contractLastPrintedAt: file.contract.lastPrintedAt ?? file.contractLastPrintedAt,
                contractVoidedAt: file.contract.voidedAt ?? file.contractVoidedAt,
                contractVoidReason: file.contract.voidReason ?? file.contractVoidReason,
              }}
            />
            <dl className={styles.dlGrid}>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Número de contrato</dt>
                <dd className={styles.dd} data-testid="file-contract-number">
                  {contractNumber ?? 'Sin asignar'}
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Tipo de contrato</dt>
                <dd className={styles.dd}>{displayValue(file.contract.type)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Notaría interviniente</dt>
                <dd className={styles.dd}>{displayValue(file.contract.notaryName)}</dd>
              </div>
              {/* Firma digital eliminada del paso 3: estos datos solo se muestran en expedientes antiguos que ya los tienen. */}
              {file.contract.signedAt && (
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Fecha y hora de firma</dt>
                  <dd className={styles.dd}>{displayDateTime(file.contract.signedAt)}</dd>
                </div>
              )}
              {file.contract.signedBy && (
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Firmado por</dt>
                  <dd className={styles.dd}>{displayValue(file.contract.signedBy)}</dd>
                </div>
              )}
              {file.contract.signatureConfirmed === true && (
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Firma confirmada</dt>
                  <dd className={styles.dd}>{displayBoolean(file.contract.signatureConfirmed)}</dd>
                </div>
              )}
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Huella dactilar tomada</dt>
                <dd className={styles.dd}>{displayBoolean(file.contract.fingerprintTaken)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Documento firmado</dt>
                <dd className={styles.dd}>
                  {file.contract.documentUrl ? (
                    <a
                      href={file.contract.documentUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className={styles.link}
                    >
                      Ver contrato firmado
                    </a>
                  ) : (
                    'No registrado'
                  )}
                </dd>
              </div>
            </dl>
          </section>

          {/* 5. Pagos y garantía */}
          <section className={styles.section} aria-labelledby="sec-payments-title">
            <h2 id="sec-payments-title" className={styles.sectionTitle}>
              5. Pagos y garantía
            </h2>

            <h3 className={styles.subSectionTitle}>Pago de reserva</h3>
            <dl className={styles.dlGrid}>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Monto de reserva</dt>
                <dd className={styles.dd}>{displayPen(file.payments.reservation?.amount)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Fecha de pago</dt>
                <dd className={styles.dd}>{displayDateTime(file.payments.reservation?.paidAt)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>N° de operación</dt>
                <dd className={styles.dd}>{displayValue(file.payments.reservation?.operationNumber)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Comprobante de reserva</dt>
                <dd className={styles.dd}>
                  {file.payments.reservation?.voucherUrl ? (
                    <a
                      href={file.payments.reservation.voucherUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className={styles.link}
                    >
                      Ver comprobante
                    </a>
                  ) : (
                    'No registrado'
                  )}
                </dd>
              </div>
            </dl>

            <h3 className={styles.subSectionTitle}>Cobros del alquiler</h3>
            <dl className={styles.dlGrid} data-testid="file-rent-payment">
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Monto cobrado</dt>
                <dd className={styles.dd}>{displayPen(rentPayment?.amount)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Medio de pago</dt>
                <dd className={styles.dd}>
                  {formatPaymentMethod(rentPayment?.paymentMethod ?? (rentPayment as { method?: string | null } | null)?.method)}
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Fecha de cobro</dt>
                <dd className={styles.dd}>{displayDateTime(rentPayment?.paidAt)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>N° de operación</dt>
                <dd className={styles.dd}>{displayValue(rentPayment?.operationNumber)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Comprobante del alquiler</dt>
                <dd className={styles.dd}>
                  {isSafeHttpUrl(rentPayment?.voucherUrl) ? (
                    <a
                      href={rentPayment.voucherUrl}
                      target="_blank"
                      rel="noreferrer noopener"
                      className={styles.link}
                    >
                      Ver comprobante
                    </a>
                  ) : (
                    'No registrado'
                  )}
                </dd>
              </div>
              {(() => {
                const rentActor = rentPayment as
                  | (typeof rentPayment & {
                      paidByEmail?: string | null;
                      paidByName?: string | null;
                      registeredByEmail?: string | null;
                      registeredByName?: string | null;
                    })
                  | null;
                const email = rentActor?.paidByEmail ?? rentActor?.registeredByEmail;
                const name = rentActor?.paidByName ?? rentActor?.registeredByName;
                if (!email && !name) return null;
                return (
                  <div className={styles.dlItem}>
                    <dt className={styles.dt}>Cobrado por</dt>
                    <dd className={styles.dd}>
                      <ActorLabel email={email} name={name} emptyLabel="No registrado" />
                    </dd>
                  </div>
                );
              })()}
              {(() => {
                const rentExt = rentPayment as
                  | (typeof rentPayment & { lines?: RentalChargeBreakdownLine[]; summaryText?: string | null })
                  | undefined;
                const costsExt = file.costs as
                  | (typeof file.costs & {
                      chargeBreakdown?: RentalChargeBreakdownLine[];
                      chargeBreakdownSummary?: string | null;
                      companyDriverDailyRate?: number | null;
                      companyDriverDays?: number | null;
                      companyDriverTotal?: number | null;
                    })
                  | undefined;
                const breakdownText = formatRentalChargeBreakdown({
                  apiSummaryText: rentExt?.summaryText ?? costsExt?.chargeBreakdownSummary,
                  apiLines: rentExt?.lines ?? costsExt?.chargeBreakdown,
                  rentalSubtotal: costsExt?.rentalTotal ?? null,
                  driverDailyRate: costsExt?.companyDriverDailyRate ?? null,
                  driverDays: costsExt?.companyDriverDays ?? null,
                  driverSubtotal: costsExt?.companyDriverTotal ?? null,
                  totalLabel: 'Total cobrado',
                });
                return breakdownText ? (
                  <div className={styles.dlItem} data-testid="file-rent-breakdown">
                    <dt className={styles.dt}>Desglose del cobro</dt>
                    <dd className={styles.dd}>{breakdownText}</dd>
                  </div>
                ) : null;
              })()}
            </dl>
            {(() => {
              type PendingCharge = {
                id: string;
                descripcion: string;
                monto: number;
                estado: string;
                paidByEmail?: string | null;
                paidByName?: string | null;
                cobradoPor?: { id: string; correo?: string | null; nombre: string } | null;
              };
              const paymentsExt = file.payments as typeof file.payments & {
                pendingCharges?: PendingCharge[];
              };
              const fileExt = file as typeof file & {
                closure?: { cargosAparte?: PendingCharge[] } | null;
              };
              const pending: PendingCharge[] =
                paymentsExt.pendingCharges ??
                file.returnClosure?.cargosAparte ??
                fileExt.closure?.cargosAparte ??
                [];
              if (pending.length === 0) return null;
              return (
                <div data-testid="file-pending-charges">
                  <h3 className={styles.subSectionTitle}>Cargos a cobrar aparte</h3>
                  <dl className={styles.dlGrid}>
                    {pending.map((charge) => (
                      <div key={charge.id} className={styles.dlItem}>
                        <dt className={styles.dt}>{charge.descripcion}</dt>
                        <dd className={styles.dd}>
                          <span>
                            {displayPen(charge.monto)} ({charge.estado === 'PENDING' ? 'Pendiente' : charge.estado})
                          </span>
                          {(charge.cobradoPor || charge.paidByEmail || charge.paidByName) && (
                            <div>
                              <ActorLabel
                                actor={charge.cobradoPor}
                                email={charge.paidByEmail}
                                name={charge.paidByName}
                                emptyLabel="—"
                              />
                            </div>
                          )}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              );
            })()}

            <h3 className={styles.subSectionTitle}>Garantía</h3>
            {isCompanyDriver ? (
              <p className={styles.emptyNotice}>
                No aplica garantía (alquiler con conductor de la empresa).
              </p>
            ) : (
              <dl className={styles.dlGrid}>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Garantía pactada</dt>
                  <dd className={styles.dd}>{displayPen(file.payments.deposit?.amount)}</dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Monto efectivamente depositado</dt>
                  <dd className={styles.dd}>{displayPen(file.payments.deposit?.depositedAmount)}</dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Estado de la garantía</dt>
                  <dd className={styles.dd}>{displayValue(file.payments.deposit?.status)}</dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Medio de pago</dt>
                  <dd className={styles.dd}>{displayValue(file.payments.deposit?.paymentMethod)}</dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>N° de operación</dt>
                  <dd className={styles.dd}>{displayValue(file.payments.deposit?.operationNumber)}</dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Comprobante de garantía</dt>
                  <dd className={styles.dd}>
                    {file.payments.deposit?.voucherUrl ? (
                      <a
                        href={file.payments.deposit.voucherUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className={styles.link}
                      >
                        Ver comprobante
                      </a>
                    ) : (
                      'No registrado'
                    )}
                  </dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Acta de devolución de la garantía</dt>
                  <dd className={styles.dd}>
                    {file.payments.deposit?.returnActUrl ? (
                      <a
                        href={file.payments.deposit.returnActUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className={styles.link}
                      >
                        Ver acta
                      </a>
                    ) : (
                      'No registrado'
                    )}
                  </dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Voucher de devolución firmado</dt>
                  <dd className={styles.dd}>
                    {file.payments.deposit?.returnVoucherUrl ? (
                      <a
                        href={file.payments.deposit.returnVoucherUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className={styles.link}
                      >
                        Ver voucher
                      </a>
                    ) : (
                      'No registrado'
                    )}
                  </dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Acta de deslinde</dt>
                  <dd className={styles.dd}>
                    {file.payments.deposit?.disclaimerActUrl ? (
                      <a
                        href={file.payments.deposit.disclaimerActUrl}
                        target="_blank"
                        rel="noreferrer noopener"
                        className={styles.link}
                      >
                        Ver acta de deslinde
                      </a>
                    ) : (
                      'No registrado'
                    )}
                  </dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Monto devuelto al cliente</dt>
                  <dd className={styles.dd}>{displayPen(liquidation.refundedAmount)}</dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Monto retenido por la empresa</dt>
                  <dd className={styles.dd}>{displayPen(liquidation.retainedAmount)}</dd>
                </div>
                {liquidation.extraToCollect !== null && liquidation.extraToCollect > 0 && (
                  <div className={styles.dlItem}>
                    <dt className={styles.dt}>Saldo adicional a cobrar al cliente</dt>
                    <dd className={styles.dd} data-testid="file-extra-to-collect">{displayPen(liquidation.extraToCollect)}</dd>
                  </div>
                )}
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Fecha de liquidación</dt>
                  <dd className={styles.dd}>{displayDateTime(file.payments.deposit?.settledAt)}</dd>
                </div>
              </dl>
            )}
          </section>

          {/* 6. Inspección de entrega */}
          <section className={styles.section} aria-labelledby="sec-delivery-title">
            <h2 id="sec-delivery-title" className={styles.sectionTitle}>
              6. Inspección de entrega
            </h2>
            <dl className={styles.dlGrid}>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Inspección realizada</dt>
                <dd className={styles.dd}>{displayBoolean(file.deliveryInspection.performed)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Formato de inspección</dt>
                <dd className={styles.dd}>{displayValue(file.deliveryInspection.formatCode)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Fecha y hora</dt>
                <dd className={styles.dd}>{displayDateTime(file.deliveryInspection.inspectedAt)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Inspector</dt>
                <dd className={styles.dd} data-testid="file-delivery-inspected-by">
                  <ActorLabel
                    email={file.deliveryInspection.inspectedByEmail}
                    name={file.deliveryInspection.inspectedByName}
                    fallback={file.deliveryInspection.inspectedBy}
                    emptyLabel={file.deliveryInspection.inspectedBy ? 'Usuario no identificado' : 'No registrado'}
                  />
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Odómetro inicial</dt>
                <dd className={styles.dd}>
                  {file.deliveryInspection.odometerKm != null
                    ? `${file.deliveryInspection.odometerKm} km`
                    : 'No registrado'}
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Nivel de combustible</dt>
                <dd className={styles.dd}>
                  {file.deliveryInspection.fuelLevelLines != null
                    ? `${file.deliveryInspection.fuelLevelLines}${file.fuelMaxLines != null ? ` / ${file.fuelMaxLines}` : ''} líneas`
                    : 'No registrado'}
                </dd>
              </div>
              <RentalFileInspectionEvidence
                inspection={file.deliveryInspection}
                evidenceItems={deliveryEvidence}
                testIdPrefix="delivery"
              />
            </dl>
          </section>

          {/* 7. Inspección de devolución */}
          <section className={styles.section} aria-labelledby="sec-return-title">
            <h2 id="sec-return-title" className={styles.sectionTitle}>
              7. Inspección de devolución
            </h2>
            <dl className={styles.dlGrid}>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Inspección realizada</dt>
                <dd className={styles.dd}>{displayBoolean(file.returnInspection.performed)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Formato de inspección</dt>
                <dd className={styles.dd}>{displayValue(file.returnInspection.formatCode)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Fecha y hora</dt>
                <dd className={styles.dd}>{displayDateTime(file.returnInspection.inspectedAt)}</dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Inspector</dt>
                <dd className={styles.dd} data-testid="file-return-inspected-by">
                  <ActorLabel
                    email={file.returnInspection.inspectedByEmail}
                    name={file.returnInspection.inspectedByName}
                    fallback={file.returnInspection.inspectedBy}
                    emptyLabel={file.returnInspection.inspectedBy ? 'Usuario no identificado' : 'No registrado'}
                  />
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Odómetro final</dt>
                <dd className={styles.dd}>
                  {file.returnInspection.odometerKm != null
                    ? `${file.returnInspection.odometerKm} km`
                    : 'No registrado'}
                </dd>
              </div>
              <div className={styles.dlItem}>
                <dt className={styles.dt}>Nivel de combustible</dt>
                <dd className={styles.dd}>
                  {file.returnInspection.fuelLevelLines != null
                    ? `${file.returnInspection.fuelLevelLines}${file.fuelMaxLines != null ? ` / ${file.fuelMaxLines}` : ''} líneas`
                    : 'No registrado'}
                </dd>
              </div>
              <RentalFileInspectionEvidence
                inspection={file.returnInspection}
                testIdPrefix="return"
              />
            </dl>
          </section>

          {/* 8. Incidencias */}
          <section className={styles.section} aria-labelledby="sec-incidents-title">
            <h2 id="sec-incidents-title" className={styles.sectionTitle}>
              8. Incidencias
            </h2>
            {file.incidents.length === 0 ? (
              <p className={styles.emptyNotice}>Sin incidencias registradas</p>
            ) : (
              <div className={styles.tableContainer}>
                <table className={styles.table}>
                  <caption className="sr-only">Incidencias registradas en el alquiler</caption>
                  <thead>
                    <tr>
                      <th scope="col">Tipo</th>
                      <th scope="col">Severidad</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Fecha</th>
                      <th scope="col">Descripción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {file.incidents.map((inc) => (
                      <tr key={inc.id}>
                        <td>{inc.type}</td>
                        <td>{inc.severity}</td>
                        <td>{inc.status}</td>
                        <td>{displayDateTime(inc.createdAt)}</td>
                        <td>{inc.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* 9. Resultado y cierre */}
          <section className={styles.section} aria-labelledby="sec-closure-title">
            <h2 id="sec-closure-title" className={styles.sectionTitle}>
              9. Resultado y cierre
            </h2>
            {file.returnClosure ? (
              <dl className={styles.dlGrid}>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Devolución cerrada</dt>
                  <dd className={styles.dd}>{displayBoolean(file.returnClosure.closed)}</dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Fecha de cierre</dt>
                  <dd className={styles.dd}>{displayDateTime(file.returnClosure.closedAt)}</dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Cerrado por</dt>
                  <dd className={styles.dd} data-testid="file-closed-by">
                    <ActorLabel
                      email={file.returnClosure.closedByEmail}
                      name={file.returnClosure.closedByName}
                      fallback={file.returnClosure.closedBy}
                      emptyLabel="—"
                    />
                  </dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Total de daños</dt>
                  <dd className={styles.dd}>{displayPen(file.returnClosure.damagesTotal)}</dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Mora por retraso</dt>
                  <dd className={styles.dd}>{displayPen(file.returnClosure.latenessFee)}</dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Penalidad de combustible</dt>
                  <dd className={styles.dd}>{displayPen(file.returnClosure.fuelPenalty)}</dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Descuentos manuales</dt>
                  <dd className={styles.dd}>{displayPen(file.returnClosure.manualDiscountsTotal)}</dd>
                </div>
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Monto retenido de la garantía</dt>
                  <dd className={styles.dd}>
                    {displayPen(liquidation.retainedAmount ?? file.returnClosure.finalSettlementAmount)}
                  </dd>
                </div>
                {(liquidation.refundedAmount != null || file.returnClosure.refundedAmount != null) && (
                  <div className={styles.dlItem} data-testid="file-closure-refund">
                    <dt className={styles.dt}>Monto a devolver</dt>
                    <dd className={styles.dd}>
                      {displayPen(liquidation.refundedAmount ?? file.returnClosure.refundedAmount)}
                    </dd>
                  </div>
                )}
                {(() => {
                  const saldoPendiente =
                    file.returnClosure.saldoPendienteCobro?.monto ??
                    liquidation.extraToCollect ??
                    file.returnClosure.extraToCollect ??
                    0;
                  return saldoPendiente > 0 ? (
                    <div className={styles.dlItem} data-testid="file-closure-pending-balance">
                      <dt className={styles.dt}>Saldo pendiente de cobro al cliente</dt>
                      <dd className={styles.dd}>{displayPen(saldoPendiente)}</dd>
                    </div>
                  ) : null;
                })()}
                <div className={styles.dlItem}>
                  <dt className={styles.dt}>Observaciones finales</dt>
                  <dd className={styles.dd}>{displayValue(file.returnClosure.notes)}</dd>
                </div>
              </dl>
            ) : (
              <p className={styles.emptyNotice}>Devolución no cerrada aún</p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
