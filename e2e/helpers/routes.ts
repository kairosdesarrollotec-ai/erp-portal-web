import { expect, type Page } from '@playwright/test';
import { makeFakeJwt, resolveRoleOption, type E2eRoleOption } from './role-presets';
import * as EF from './e2e-fixtures';

// Re-exports so existing specs can keep importing from './helpers/routes'
// Explicit named re-exports avoid esbuild export* + dynamic import conflict
export * from './role-presets';
export {
  SINGLE_ASSIGNMENT,
  MULTI_ASSIGNMENTS,
  RESERVATION_FIXTURE,
  INQUIRY_FIXTURE,
  CUSTOMER_FIXTURE,
  RENTAL_FIXTURE,
  VEHICLE_FIXTURE,
  makeEvidenceFixture,
} from './e2e-fixtures';
export { interceptAdmin } from './admin-routes';

export async function interceptFirebaseAuth(
  page: Page,
  email = 'agente@veloxrent.pe',
  options: { hasTotpFactor?: boolean; enrollEmitsSecondFactor?: boolean } = {},
): Promise<void> {
  let hasTotp = options.hasTotpFactor !== false;
  const enrollEmitsSecondFactor = options.enrollEmitsSecondFactor !== false;
  let currentIdToken = makeFakeJwt(email, { secondFactor: hasTotp ? 'totp' : null });
  const nowMs = String(Date.now());

  // 1. Catch-all para otras llamadas de inicializacion del SDK (baja prioridad).
  // accounts:lookup requiere users[] — el SDK falla si el array esta ausente.
  await page.route('**/identitytoolkit.googleapis.com/**', (route) => {
    const url = route.request().url();
    if (url.includes('accounts:lookup')) {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          kind: 'identitytoolkit#GetAccountInfoResponse',
          users: [{
            localId: 'fake-uid-e2e',
            email,
            emailVerified: true,
            lastLoginAt: nowMs,
            createdAt: '1000000000000',
            validSince: '1000000000',
            ...(hasTotp
              ? {
                  mfaInfo: [{
                    mfaEnrollmentId: 'totp-e2e-1',
                    displayName: 'Authenticator',
                    enrolledAt: '2026-10-01T00:00:00Z',
                    totpInfo: {},
                  }],
                }
              : {}),
          }],
        }),
      });
    } else if (url.includes('mfaEnrollment:start')) {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          totpSessionInfo: {
            sharedSecretKey: 'JBSWY3DPEHPK3PXP',
            hashingAlgorithm: 'SHA1',
            verificationCodeLength: 6,
            periodSec: 30,
            finalizeEnrollmentTime: '2026-12-31T00:00:00Z',
            sessionInfo: 'mock-totp-session-e2e',
          },
        }),
      });
    } else if (url.includes('mfaEnrollment:finalize')) {
      hasTotp = true;
      currentIdToken = makeFakeJwt(email, {
        secondFactor: enrollEmitsSecondFactor ? 'totp' : null,
      });
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          idToken: currentIdToken,
          refreshToken: 'fake-refresh-token-enrolled',
        }),
      });
    } else if (url.includes('mfaSignIn:finalize')) {
      currentIdToken = makeFakeJwt(email, { secondFactor: 'totp' });
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          idToken: currentIdToken,
          refreshToken: 'fake-refresh-token-mfa',
        }),
      });
    } else {
      route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) });
    }
  });

  // 2. Refresco de token (securetoken).
  await page.route('**/securetoken.googleapis.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        access_token: currentIdToken,
        id_token: currentIdToken,
        refresh_token: 'fake-refresh-token',
        expires_in: '3600',
      }),
    }),
  );

  // 3. signInWithEmailAndPassword (alta prioridad — registrado ultimo, corre primero).
  await page.route('**/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        kind: 'identitytoolkit#VerifyPasswordResponse',
        localId: 'fake-uid-e2e',
        email,
        idToken: currentIdToken,
        registered: true,
        refreshToken: 'fake-refresh-token',
        expiresIn: '3600',
      }),
    }),
  );
}

export async function interceptBackendAuth(
  page: Page,
  options: { assignments?: typeof EF.MULTI_ASSIGNMENTS; role?: E2eRoleOption } = {},
): Promise<void> {
  const resolvedAssignments = options.assignments ?? [EF.SINGLE_ASSIGNMENT];
  const { role, permissions } = resolveRoleOption(options.role);

  // GET /me/permissions: unica fuente del front para mostrar u ocultar modulos y acciones.
  await page.route('**/me/permissions**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        role,
        matrixVersion: 1,
        permissions: permissions.map((p) => {
          const [module, action] = p.split('.');
          return { module, action };
        }),
      }),
    }),
  );

  await page.route('**/audit/login-attempts', (route) =>
    route.fulfill({ status: 201, contentType: 'application/json', body: '{}' }),
  );

  await page.route('**/users/me/activation-status', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ requiresPasswordChange: false, requiresMfaEnrollment: false }),
    }),
  );

  await page.route('**/users/me/complete-activation', (route) =>
    route.fulfill({
      status: 204,
      body: '',
    }),
  );

  await page.route('**/users/me/assignments', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ assignments: resolvedAssignments }),
    }),
  );

  await page.route('**/users/me/work-context', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
  );

  await page.route('**/users/me/dashboard**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ role, state: 'EMPTY' }),
    }),
  );

  await page.route('**/notifications**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ notifications: [], total: 0, unread: 0 }),
    }),
  );
}

export async function interceptRentals(
  page: Page,
  options: { list?: object[]; detail?: object; evidence?: object[] } = {},
): Promise<void> {
  const list = options.list ?? [EF.RENTAL_FIXTURE];
  let detail = options.detail ?? EF.RENTAL_FIXTURE;
  const evidence: object[] = [...(options.evidence ?? [])];

  // ENTREGA-04 consulta el estado confirmado por el servidor antes de habilitar
  // el avance. El fixture ya representa evidencia persistida, por lo que el
  // contrato sync.yaml responde SYNCED sin conflictos abiertos.
  await page.route(/\/sync\/checklists\/ENTREGA\/[^/?]+(\?.*)?$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        checklistType: 'ENTREGA',
        sourceId: route.request().url().match(/\/ENTREGA\/([^/?]+)/)?.[1] ?? EF.RENTAL_FIXTURE.id,
        status: 'SYNCED',
        serverConfirmedAt: '2026-10-01T09:00:00Z',
        stateVersion: 1,
        openConflicts: [],
      }),
    }),
  );

  // GET /rentals/:id/evidence - ALQ-09, lista de evidencia real (foto/video).
  // POST /rentals/:id/evidence - registro de una evidencia ya subida (Ola 2: video del alcoholimetro y documento MTC del paso 2).
  await page.route(/\/rentals\/[^/]+\/evidence(\?.*)?$/, (route) => {
    if (route.request().method() === 'POST') {
      // Paso 3 (1-dic): la evidencia registrada (hoja del biométrico / constancia RENIEC) aparece luego en el listado.
      const body = (route.request().postDataJSON() ?? {}) as { type?: string; zone?: string };
      const created = {
        id: `ev-e2e-${evidence.length + 1}`,
        rentalId: EF.RENTAL_FIXTURE.id,
        type: body.type ?? 'PHOTO',
        zone: body.zone ?? 'FRONTAL',
        objectUrl: 'gs://fake-bucket/fake-evidence',
        uploadedBy: 'fake-uid-e2e',
        uploadedAt: '2026-12-01T15:00:00Z',
      };
      evidence.push(created);
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(created) });
    }
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(evidence) });
  });

  // POST /rentals/:id/evidence/upload-url - sesion firmada para subir una evidencia (reusa el GCS falso de abajo).
  await page.route(/\/rentals\/[^/]+\/evidence\/upload-url/, (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ uploadUrl: 'http://localhost:9999/fake-gcs-upload', objectUrl: 'gs://fake-bucket/fake-evidence' }),
    });
  });

  const notaryDetail = {
    ...detail,
    status: 'CONTRACTING',
    version: 3,
    notaryEvaluation: {
      result: 'MANDATORY',
      reason: 'Vehículo de categoría que requiere notaría obligatoria.',
      approvedBy: null,
    },
  };

  const contractDetail = {
    ...notaryDetail,
    status: 'PENDING_DELIVERY',
    version: 3,
    // El API exige un número de contrato vigente para confirmar la entrega (422 CONTRACT_NUMBER_REQUIRED).
    contract: {
      documentRef: `CONTRATO-${EF.RENTAL_FIXTURE.id.slice(0, 8)}`,
      contractNumber: 'LIM-000001',
      contractStatus: 'ISSUED',
      contractPrintCount: 1,
    },
    deposit: { originalAmount: '500.00', currency: 'PEN' },
  };

  // Document upload session (LICENSE, ID_DOCUMENT, PROOF_OF_ADDRESS)
  await page.route(/\/rentals\/[^/]+\/documents\/upload-url/, (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        uploadUrl: 'http://localhost:9999/fake-gcs-upload',
        objectUrl: 'gs://fake-bucket/fake-doc.jpg',
      }),
    });
  });

  // Fake GCS upload endpoint
  await page.route('**/fake-gcs-upload', (route) =>
    route.fulfill({ status: 200 }),
  );

  // Record document after upload
  await page.route(/\/rentals\/[^/]+\/documents$/, (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    return route.fulfill({ status: 201, contentType: 'application/json', body: '{}' });
  });

  // Command: validate-documents
  await page.route(/\/rentals\/[^/]+\/commands\/validate-documents/, (route) => {
    detail = { ...detail, status: 'VALIDATION', version: 2 };
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify(detail),
    });
  });

  // Command: register-alcohol-test
  await page.route(/\/rentals\/[^/]+\/commands\/register-alcohol-test/, (route) => {
    detail = { ...detail, status: 'NOTARY_EVALUATION', alcoholTestResult: 'FAVORABLE', version: 3 };
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify(detail),
    });
  });

  // Query: contract-template selection (holderType/withDriver)
  await page.route(/\/rentals\/[^/]+\/contract-template/, (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        variant: { holderType: 'NATURAL', withDriver: false },
        requestedType: 'RENTAL_CONTRACT',
        fallbackUsed: false,
        template: { id: 'tpl-e2e-001', type: 'RENTAL_CONTRACT', name: 'Plantilla Estándar E2E', versionNumber: 1 },
      }),
    });
  });

  // Command: evaluate-notary
  await page.route(/\/rentals\/[^/]+\/commands\/evaluate-notary/, (route) => {
    detail = { ...notaryDetail, alcoholTestResult: detail.alcoholTestResult ?? 'FAVORABLE' };
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ rental: detail, evaluation: notaryDetail.notaryEvaluation }),
    });
  });

  // Command: approve-notary-exception
  await page.route(/\/rentals\/[^/]+\/commands\/approve-notary-exception/, (route) =>
    route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ ...notaryDetail, notaryEvaluation: { ...notaryDetail.notaryEvaluation, approvedBy: 'fake-uid-e2e' } }),
    }),
  );

  // Ola 2: catalogo de cuentas bancarias destino y expediente (monto de alquiler sugerido) del paso 3.
  await page.route(/\/rentals\/catalogs\/company-bank-accounts/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { id: '11111111-1111-4111-8111-111111111111', bankName: 'BCP', accountNumber: '191-0000001-0-11', cci: null },
        { id: '22222222-2222-4222-8222-222222222222', bankName: 'BBVA', accountNumber: '0011-0000-02', cci: null },
      ]),
    }),
  );
  await page.route(/\/rentals\/[^/]+\/file(\?.*)?$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ costs: { rentalTotal: 450 } }),
    }),
  );

  // REQ-VR-23: correlativo de contrato (print / void / lista por sede). Estado en memoria por prueba.
  let issuedNumber: { printCount: number; isVoided: boolean; voidReason: string | null } | null = null;
  const e2eCorrelative = 'LIM-000001';
  await page.route(/\/rentals\/branches\/[^/]+\/contract-sequences/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        companyId: 'e2e-company',
        branchId: 'e2e-branch',
        branchName: 'Lima',
        lastSequenceNumber: issuedNumber ? 1 : 0,
        detectedGaps: [],
        issuedContracts: issuedNumber
          ? [
              {
                rentalId: EF.RENTAL_FIXTURE.id,
                contractId: 'contract-e2e-001',
                internalReference: `CONTRATO-${EF.RENTAL_FIXTURE.id.slice(0, 8)}`,
                correlativeNumber: e2eCorrelative,
                sequenceNumber: 1,
                printCount: issuedNumber.printCount,
                isVoided: issuedNumber.isVoided,
                voidReason: issuedNumber.voidReason,
                printedBy: 'e2e-user',
                printedAt: '2026-11-30T15:00:00.000Z',
              },
            ]
          : [],
      }),
    }),
  );
  await page.route(/\/rentals\/[^/]+\/contract\/document(\?.*)?$/, (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    if (issuedNumber?.isVoided) {
      return route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ code: 'CONTRACT_VOIDED', detail: 'El contrato fue anulado.' }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/pdf',
      body: Buffer.from('%PDF-1.4\n%E2E Contract PDF\n%%EOF'),
    });
  });
  await page.route(/\/rentals\/[^/]+\/contract\/print/, (route) => {
    const preview = (route.request().postDataJSON() as { preview?: boolean }).preview === true;
    const reprint = !preview && issuedNumber !== null;
    if (!preview) issuedNumber = { printCount: (issuedNumber?.printCount ?? 0) + 1, isVoided: false, voidReason: null };
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        rentalId: EF.RENTAL_FIXTURE.id,
        internalReference: `CONTRATO-${EF.RENTAL_FIXTURE.id.slice(0, 8)}`,
        correlativeNumber: preview ? null : e2eCorrelative,
        sequenceNumber: preview ? null : 1,
        printType: preview ? 'PREVIEW' : reprint ? 'REPRINT' : 'FIRST_PRINT',
        watermark: preview ? 'Borrador' : reprint ? 'Reimpresión' : null,
        isReprint: reprint,
        templateVersion: 1,
        pageFormat: 'Página X de Y',
        printedAt: '2026-11-30T15:00:00.000Z',
        printedBy: 'e2e-user',
      }),
    });
  });
  await page.route(/\/rentals\/[^/]+\/contract\/void/, (route) => {
    const { reason } = route.request().postDataJSON() as { reason: string };
    issuedNumber = { printCount: issuedNumber?.printCount ?? 1, isVoided: true, voidReason: reason };
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        rentalId: EF.RENTAL_FIXTURE.id,
        contractId: 'contract-e2e-001',
        correlativeNumber: e2eCorrelative,
        isVoided: true,
        voidReason: reason,
        voidedBy: 'e2e-user',
        voidedAt: '2026-11-30T16:00:00.000Z',
      }),
    });
  });

  // Command: formalize-contract
  await page.route(/\/rentals\/[^/]+\/commands\/formalize-contract/, (route) => {
    detail = { ...contractDetail, alcoholTestResult: detail.alcoholTestResult ?? 'FAVORABLE' };
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify(detail),
    });
  });

  // Command: complete-delivery
  await page.route(/\/rentals\/[^/]+\/commands\/complete-delivery/, (route) => {
    detail = { ...contractDetail, status: 'ACTIVE', version: 5, alcoholTestResult: detail.alcoholTestResult ?? 'FAVORABLE' };
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify(detail),
    });
  });

  // POST /rentals/from-reservation/:id
  await page.route(/\/rentals\/from-reservation\/[^?/]+/, (route) =>
    route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify(detail),
    }),
  );

  // POST /rentals (create)
  await page.route(/\/rentals$/, (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify(detail),
    });
  });

  // GET /rentals/:id (detail — registered after POST to have lower priority)
  await page.route(/\/rentals\/[^?/]+(\?.*)?$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(detail),
    }),
  );

  // GET /rentals/notary-schedule (F4): se registra DESPUES de /rentals/:id para tener prioridad sobre ese patron.
  await page.route(/\/rentals\/notary-schedule(\?.*)?$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        notaryName: 'Notaría Carmen Vilchez',
        timezone: 'America/Lima',
        summary: 'Lun–Vie 08:30–13:00 y 15:00–19:00, Sáb 09:00–13:00',
        windows: [
          { dayOfWeek: 1, startTime: '08:30', endTime: '13:00' },
          { dayOfWeek: 1, startTime: '15:00', endTime: '19:00' },
        ],
        evaluation: {
          evaluatedAt: new Date().toISOString(),
          isOpen: true,
          reasonCode: 'OPEN',
          closedReason: null,
          holidayDescription: null,
          nextAvailableSlot: null,
          nextAvailableSlotLabel: null,
        },
      }),
    }),
  );

  // GET /rentals (list — registered last)
  await page.route(/\/rentals(\?.*)?$/, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(list),
    }),
  );
}

/** Intercepta GET /reservations y GET /reservations/:id. */
export async function interceptReservations(
  page: Page,
  options: { list?: object[]; detail?: object } = {},
): Promise<void> {
  const list = options.list ?? [EF.RESERVATION_FIXTURE];
  const detail = options.detail ?? EF.RESERVATION_FIXTURE;

  await page.route(/\/reservations\/[^?]+/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detail) }),
  );

  await page.route(/\/reservations(\?.*)?$/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(list) }),
  );
}

/** Intercepta GET /inquiries y GET /inquiries/:id. */
export async function interceptInquiries(
  page: Page,
  options: { list?: object[]; detail?: object; customer?: object } = {},
): Promise<void> {
  const list = options.list ?? [EF.INQUIRY_FIXTURE];
  const detail = options.detail ?? { ...EF.INQUIRY_FIXTURE, interactions: [], quotations: [] };
  const customer = options.customer ?? EF.CUSTOMER_FIXTURE;

  await page.route(/\/customers\/[^?/]+(\?.*)?$/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(customer) }),
  );

  await page.route(/\/inquiries\/[^?/]+(\?.*)?$/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detail) }),
  );

  await page.route(/\/inquiries(\?.*)?$/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(list) }),
  );
}

/** Intercepta GET /customers y GET /customers/:id */
export async function interceptCustomers(
  page: Page,
  options: { list?: object[]; detail?: object } = {},
): Promise<void> {
  const list = options.list ?? [EF.CUSTOMER_FIXTURE];
  const detail = options.detail ?? EF.CUSTOMER_FIXTURE;

  await page.route(/\/customers\/[^?/]+(\?.*)?$/, (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(detail),
    });
  });

  await page.route(/\/customers(\?.*)?$/, (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: list, total: list.length }),
    });
  });
}

/** Intercepta GET /fleet/vehicles y GET /fleet/vehicles/:id */
export async function interceptFleet(
  page: Page,
  options: { list?: object[]; detail?: object } = {},
): Promise<void> {
  const list = options.list ?? [EF.VEHICLE_FIXTURE];
  const detail = options.detail ?? EF.VEHICLE_FIXTURE;

  await page.route(/\/fleet\/vehicles\/[^?/]+(\?.*)?$/, (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(detail),
    });
  });

  await page.route(/\/fleet\/vehicles(\?.*)?$/, (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: list, total: list.length }),
    });
  });
}

/**
 * Espera a que el front termine de cargar los permisos efectivos (GET /me/permissions)
 * del contexto actual. Imprescindible antes de afirmar que algo NO se muestra: sin
 * esta espera, un `toHaveCount(0)` pasaria solo porque los permisos aun no llegaron.
 */
export async function waitForPermissionsReady(page: Page): Promise<void> {
  await expect(page.getByRole('navigation', { name: 'Módulos del sistema' })).toHaveAttribute(
    'data-permissions-status',
    'ready',
  );
}

/** Realiza el flujo de login completo via UI (Firebase y backend interceptados). */
export async function loginViaUI(
  page: Page,
  options: { email?: string; password?: string; assignments?: typeof EF.MULTI_ASSIGNMENTS; role?: E2eRoleOption } = {},
): Promise<void> {
  const email = options.email ?? 'agente@veloxrent.pe';
  const password = options.password ?? 'Velox2026!';

  await interceptFirebaseAuth(page, email);
  await interceptBackendAuth(page, { assignments: options.assignments, role: options.role });

  await page.goto('/');
  await page.getByLabel('Correo o usuario').fill(email);
  // exact:true evita la ambiguedad con el boton aria-label="Mostrar contraseña"
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Ingresar' }).click();
}
