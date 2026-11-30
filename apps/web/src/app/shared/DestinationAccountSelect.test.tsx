import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DestinationAccountSelect } from './DestinationAccountSelect';

const accounts = [
  { id: 'a1', bankName: 'BCP', accountNumber: '191-1', cci: null },
  { id: 'a2', bankName: 'BBVA', accountNumber: '0011-2', cci: null },
];

describe('DestinationAccountSelect', () => {
  it('lista las cuentas y avisa la elección', () => {
    const onChange = vi.fn();
    render(<DestinationAccountSelect label="Cuenta destino X" accounts={accounts} value="" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/Cuenta destino X/), { target: { value: 'a2' } });
    expect(onChange).toHaveBeenCalledWith('a2');
    expect(screen.getByRole('option', { name: /BBVA/ })).toBeInTheDocument();
  });

  it('muestra el error recibido', () => {
    render(<DestinationAccountSelect label="Cuenta" accounts={accounts} value="" onChange={vi.fn()} error="Selecciona la cuenta bancaria destino." />);
    expect(screen.getByText('Selecciona la cuenta bancaria destino.')).toBeInTheDocument();
  });

  it('distingue «no pudimos cargar» de «la empresa no tiene cuentas»', () => {
    const { rerender } = render(<DestinationAccountSelect label="Cuenta" accounts={[]} loadFailed value="" onChange={vi.fn()} />);
    expect(screen.getByText(/No pudimos cargar las cuentas bancarias/)).toBeInTheDocument();
    rerender(<DestinationAccountSelect label="Cuenta" accounts={[]} value="" onChange={vi.fn()} />);
    expect(screen.getByText(/no tiene cuentas bancarias activas/)).toBeInTheDocument();
  });

  it('deshabilitado mientras carga', () => {
    render(<DestinationAccountSelect label="Cuenta" accounts={[]} loading value="" onChange={vi.fn()} />);
    expect(screen.getByLabelText(/Cuenta/)).toBeDisabled();
  });
});
