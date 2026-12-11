import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { RentalWizardShell } from './RentalWizardShell';

vi.mock('../shared/AppHeader', () => ({ AppHeader: () => <header /> }));

function renderShell(props: Partial<React.ComponentProps<typeof RentalWizardShell>> = {}) {
  return render(
    <MemoryRouter>
      <RentalWizardShell stage={3} title="Garantía y contrato" onContinue={() => {}} {...props}>
        <p>contenido</p>
      </RentalWizardShell>
    </MemoryRouter>,
  );
}

describe('RentalWizardShell: volver (T9)', () => {
  it('sin onBack ni onStepSelect no hay boton Volver ni pasos navegables', () => {
    renderShell();
    expect(screen.queryByTestId('back-btn')).not.toBeInTheDocument();
    expect(screen.queryByTestId('step-link-1')).not.toBeInTheDocument();
  });

  it('el boton Volver y los pasos completados llaman a sus callbacks; el activo y los pendientes no son enlaces', () => {
    const onBack = vi.fn();
    const onStepSelect = vi.fn();
    renderShell({ onBack, onStepSelect });
    fireEvent.click(screen.getByTestId('back-btn'));
    expect(onBack).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('step-link-2'));
    expect(onStepSelect).toHaveBeenCalledWith(2);
    expect(screen.getByTestId('step-link-1')).toBeInTheDocument();
    expect(screen.queryByTestId('step-link-3')).not.toBeInTheDocument();
    expect(screen.queryByTestId('step-link-4')).not.toBeInTheDocument();
  });

  it('muestra Volver aunque la etapa no tenga boton Continuar', () => {
    renderShell({ onContinue: undefined, onBack: () => {} });
    expect(screen.getByTestId('back-btn')).toBeInTheDocument();
  });
});
