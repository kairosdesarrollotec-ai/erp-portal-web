import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { axe } from 'jest-axe';
import { DepositReviewPanel } from './DepositReviewPanel';
import { baseContext, makeReturn } from './test-utils';
import { ReturnCommandError } from './returns-client';
import { setPermissions } from '../../test/permissions';

const getReviewMock = vi.fn();
const completeMock = vi.fn();
const deductionMock = vi.fn();

vi.mock('./returns-client', async () => {
  const actual = await vi.importActual<typeof import('./returns-client')>('./returns-client');
  return {
    ...actual,
    getDepositReview: (...args: unknown[]) => getReviewMock(...args),
    completeDepositReview: (...args: unknown[]) => completeMock(...args),
    registerManualDeduction: (...args: unknown[]) => deductionMock(...args),
  };
});

const KEYS = ['FUEL', 'LATE_RETURN', 'CLEANING', 'TIRE', 'OTHER'] as const;
const LABELS = { FUEL: 'Combustible', LATE_RETURN: 'Retraso', CLEANING: 'Limpieza', TIRE: 'Llanta', OTHER: 'Otros' };

const review = (over: Record<string, unknown> = {}) => ({
  returnId: 'ret-1',
  rentalId: 'rent-1',
  depositRequired: true,
  contractDepositAmount: 1000,
  depositedAmount: 1000,
  depositShortfall: 0,
  automaticChecks: {
    receptionComplete: true,
    receiptsValidated: true,
    evidenceComplete: true,
    noOpenIncidents: true,
    damagesResolved: true,
    allPassed: true,
  },
  manualChecks: KEYS.map((k) => ({ checkKey: k, label: LABELS[k], status: 'PENDING' })),
  manualDeductions: [],
  reviewed: false,
  canRelease: false,
  ...over,
});

const PERMS = ['RETURN.READ', 'RETURN.CLOSE_FINANCIAL', 'RETURN.REVIEW_DEPOSIT_RELEASE'];

function mount(ret = makeReturn({ status: 'SIN_DANOS' })) {
  const props = {
    ret,
    context: baseContext,
    getIdToken: vi.fn().mockResolvedValue('tok'),
    reload: vi.fn().mockResolvedValue(undefined),
    onReviewChange: vi.fn(),
  };
  const utils = render(<DepositReviewPanel {...props} />);
  return { props, ...utils };
}

async function answerAll(value: 'applies' | 'not-applies') {
  for (const k of KEYS) fireEvent.click(await screen.findByTestId(`manual-${k}-${value}`));
}

describe('DepositReviewPanel (REQ-VR-13)', () => {
  beforeEach(() => {
    [getReviewMock, completeMock, deductionMock].forEach((m) => m.mockReset());
    getReviewMock.mockResolvedValue(review());
    setPermissions(PERMS);
  });

  it('carga la revisión y muestra los puntos automáticos conformes y pendientes', async () => {
    getReviewMock.mockResolvedValue(
      review({
        automaticChecks: {
          receptionComplete: true,
          receiptsValidated: false,
          evidenceComplete: true,
          noOpenIncidents: true,
          damagesResolved: true,
          allPassed: false,
          details: { receiptsNotes: 'Falta el comprobante de la garantía' },
        },
      }),
    );
    const { props } = mount();

    expect(await screen.findByTestId('auto-receptionComplete')).toHaveAttribute('data-ok', 'true');
    expect(screen.getByTestId('auto-receiptsValidated')).toHaveAttribute('data-ok', 'false');
    expect(screen.getByTestId('auto-receiptsValidated')).toHaveTextContent('Falta el comprobante de la garantía');
    expect(getReviewMock).toHaveBeenCalledWith('tok', 'ret-1', 'c1', 'b1');
    await waitFor(() => expect(props.onReviewChange).toHaveBeenCalledWith(expect.objectContaining({ returnId: 'ret-1' })));
  });

  it('avisa el faltante cuando la garantía depositada es menor que la pactada', async () => {
    getReviewMock.mockResolvedValue(review({ depositedAmount: 800, depositShortfall: 200 }));
    mount();
    expect(await screen.findByTestId('deposit-shortfall')).toHaveTextContent('S/ 200.00');
  });

  it('no permite completar hasta responder los 5 puntos manuales y tener los automáticos conformes', async () => {
    mount();
    const button = await screen.findByTestId('complete-deposit-review');
    expect(button).toBeDisabled();
    fireEvent.click(screen.getByTestId('manual-FUEL-not-applies'));
    expect(button).toBeDisabled();
    await answerAll('not-applies');
    expect(button).toBeEnabled();
  });

  it('con puntos automáticos pendientes el botón sigue deshabilitado aunque todo esté respondido', async () => {
    getReviewMock.mockResolvedValue(
      review({
        automaticChecks: {
          receptionComplete: false,
          receiptsValidated: true,
          evidenceComplete: true,
          noOpenIncidents: true,
          damagesResolved: true,
          allPassed: false,
        },
      }),
    );
    mount();
    await answerAll('not-applies');
    expect(screen.getByTestId('complete-deposit-review')).toBeDisabled();
  });

  it('completa la revisión enviando las 5 respuestas con la versión del expediente y recarga', async () => {
    completeMock.mockResolvedValue(review({ reviewed: true, canRelease: true }));
    const { props } = mount();
    await answerAll('not-applies');
    fireEvent.click(screen.getByTestId('complete-deposit-review'));

    await waitFor(() => expect(completeMock).toHaveBeenCalledTimes(1));
    const args = completeMock.mock.calls[0];
    expect(args.slice(0, 5)).toEqual(['tok', 'ret-1', 'c1', 'b1', 2]);
    const answers = args[5] as Array<{ checkKey: string; applies: boolean }>;
    expect(answers).toHaveLength(5);
    expect(answers.map((a) => a.checkKey).sort()).toEqual([...KEYS].sort());
    expect(answers.every((a) => a.applies === false)).toBe(true);
    await waitFor(() => expect(props.reload).toHaveBeenCalled());
  });

  it('registra un descuento manual solo con monto > 0 y motivo de 3+ caracteres, con la versión y recargando', async () => {
    deductionMock.mockResolvedValue({ id: 'm1', returnId: 'ret-1', type: 'LIMPIEZA', amount: 60, reason: 'Interior sucio', registeredAt: 'x', registeredBy: 'u' });
    const { props } = mount();
    const button = await screen.findByRole('button', { name: 'Registrar descuento' });
    expect(button).toBeDisabled();

    fireEvent.change(screen.getByTestId('deduction-amount'), { target: { value: '0' } });
    fireEvent.change(screen.getByTestId('deduction-reason'), { target: { value: 'Interior sucio' } });
    expect(button).toBeDisabled();

    fireEvent.change(screen.getByTestId('deduction-amount'), { target: { value: '60' } });
    fireEvent.change(screen.getByTestId('deduction-reason'), { target: { value: 'ab' } });
    expect(button).toBeDisabled();

    fireEvent.change(screen.getByTestId('deduction-reason'), { target: { value: 'Interior sucio' } });
    expect(button).toBeEnabled();
    fireEvent.click(button);

    await waitFor(() =>
      expect(deductionMock).toHaveBeenCalledWith('tok', 'ret-1', 'c1', 'b1', 2, { type: 'LIMPIEZA', amount: 60, reason: 'Interior sucio' }),
    );
    await waitFor(() => expect(props.reload).toHaveBeenCalled());
  });

  it('un error de dominio se muestra en lenguaje de negocio, nunca con el código técnico', async () => {
    completeMock.mockRejectedValue(new ReturnCommandError(422, { code: 'MANUAL_DEDUCTION_REQUIRED' }));
    mount();
    await answerAll('applies');
    fireEvent.click(screen.getByTestId('complete-deposit-review'));

    const alert = await screen.findByTestId('deposit-review-error');
    expect(alert).toHaveTextContent('Registra el monto y el motivo');
    expect(alert).not.toHaveTextContent('MANUAL_DEDUCTION_REQUIRED');
  });

  it('un 412 (expediente cambió) recarga el expediente', async () => {
    completeMock.mockRejectedValue(new ReturnCommandError(412, null));
    const { props } = mount();
    await answerAll('not-applies');
    fireEvent.click(screen.getByTestId('complete-deposit-review'));

    await waitFor(() => expect(props.reload).toHaveBeenCalled());
    expect(await screen.findByTestId('deposit-review-error')).toBeInTheDocument();
  });

  it('un refresco del servidor no pisa las respuestas que el usuario ya marcó', async () => {
    const { props, rerender } = mount();
    fireEvent.click(await screen.findByTestId('manual-CLEANING-applies'));
    expect(screen.getByTestId('manual-CLEANING-applies')).toBeChecked();

    rerender(<DepositReviewPanel {...props} ret={makeReturn({ status: 'SIN_DANOS', version: 3 })} />);
    await waitFor(() => expect(getReviewMock).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('manual-CLEANING-applies')).toBeChecked();
  });

  it('una revisión ya registrada precarga las respuestas del servidor y muestra quién la completó', async () => {
    getReviewMock.mockResolvedValue(
      review({
        reviewed: true,
        canRelease: true,
        reviewerName: 'Finanzas',
        reviewedAt: '2026-11-11T15:00:00.000Z',
        manualChecks: KEYS.map((k) => ({ checkKey: k, label: LABELS[k], status: 'NOT_APPLIES' })),
      }),
    );
    mount();

    expect(await screen.findByTestId('deposit-review-status')).toHaveTextContent('Revisión completada por Finanzas');
    expect(screen.getByTestId('manual-FUEL-not-applies')).toBeChecked();
    expect(screen.queryByTestId('complete-deposit-review')).not.toBeInTheDocument();
  });

  it('sin el permiso de revisar garantía muestra el aviso y no el botón de completar', async () => {
    setPermissions(['RETURN.READ', 'RETURN.CLOSE_FINANCIAL']);
    mount();

    expect(await screen.findByText(/Solo los roles con permiso de revisión de garantía/)).toBeInTheDocument();
    expect(screen.queryByTestId('complete-deposit-review')).not.toBeInTheDocument();
  });

  it('sin garantía (depositRequired = false) no renderiza el panel', async () => {
    getReviewMock.mockResolvedValue(review({ depositRequired: false }));
    const { container } = mount();
    await waitFor(() => expect(getReviewMock).toHaveBeenCalled());
    expect(screen.queryByTestId('deposit-review-panel')).not.toBeInTheDocument();
    expect(container).toBeEmptyDOMElement();
  });

  it('si no puede leer la revisión avisa con un mensaje claro', async () => {
    getReviewMock.mockRejectedValue(new Error('boom'));
    mount();
    expect(await screen.findByTestId('deposit-review-load-error')).toBeInTheDocument();
  });

  it('no tiene violaciones de accesibilidad (axe)', async () => {
    const { container } = mount();
    await screen.findByTestId('deposit-review-panel');
    expect(await axe(container)).toHaveNoViolations();
  });
});
