import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MfaChallengeModal } from './MfaChallengeModal';

describe('MfaChallengeModal Feedback (Hallazgo 1)', () => {
  it('muestra el estado de carga y mensaje de procesamiento cuando state es VALIDATING', () => {
    render(
      <MfaChallengeModal
        isOpen={true}
        state="VALIDATING"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );

    // Botón de confirmación deshabilitado con texto de validación
    const submitBtn = screen.getByRole('button', { name: /Verificando código\.\.\./i });
    expect(submitBtn).toBeDisabled();

    // Mensaje de estado accesible con role="status" y aria-live
    const statusNotice = screen.getByRole('status');
    expect(statusNotice).toBeInTheDocument();
    expect(statusNotice).toHaveTextContent('Verificando código y preparando tu sesión...');

    // Los inputs de dígitos están deshabilitados durante la validación
    const inputs = screen.getAllByRole('textbox');
    for (const input of inputs) {
      expect(input).toBeDisabled();
    }
  });

  it('permite ingresar el código y llama a onConfirm al presionar Confirmar', () => {
    const onConfirmMock = vi.fn();
    render(
      <MfaChallengeModal
        isOpen={true}
        state="READY"
        onConfirm={onConfirmMock}
        onCancel={vi.fn()}
      />,
    );

    const inputs = screen.getAllByRole('textbox');
    expect(inputs).toHaveLength(6);

    const digits = ['1', '2', '3', '4', '5', '6'];
    inputs.forEach((input, index) => {
      fireEvent.change(input, { target: { value: digits[index] } });
    });

    const submitBtn = screen.getByRole('button', { name: /Confirmar/i });
    expect(submitBtn).not.toBeDisabled();
    fireEvent.click(submitBtn);

    expect(onConfirmMock).toHaveBeenCalledWith('123456', undefined);
  });
});
