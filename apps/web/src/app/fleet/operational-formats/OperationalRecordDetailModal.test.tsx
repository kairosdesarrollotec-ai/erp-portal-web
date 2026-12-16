import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  OperationalRecordDetailModal,
  formatDetailValue,
  humanizeKey,
} from './OperationalRecordDetailModal';
import type { OperationalRecordItem } from './operational-format-types';

function makeRecord(overrides: Partial<OperationalRecordItem> = {}): OperationalRecordItem {
  return {
    id: 'rec-1',
    vehicleId: 'veh-1',
    formatType: 'FORMATO_05_RIO',
    processType: null,
    processId: null,
    odometerKm: 15250,
    fuelLevelLines: 8,
    data: { descripcion: 'La puerta posterior no cierra bien', zona: 'Exteriores' },
    observations: 'Puerta posterior floja',
    observationStatus: 'PENDIENTE',
    performedBy: 'QA Verificador',
    performedAt: '2026-11-27T16:30:00.000Z',
    createdAt: '2026-11-27T16:30:00.000Z',
    ...overrides,
  };
}

describe('OperationalRecordDetailModal (bug 2.25)', () => {
  it('no se muestra sin registro', () => {
    const { container } = render(<OperationalRecordDetailModal record={null} vehiclePlate="ABC-123" onClose={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('muestra el formato, la placa y los datos del RIO', () => {
    render(<OperationalRecordDetailModal record={makeRecord()} vehiclePlate="ABC-123" fuelMaxLines={16} onClose={vi.fn()} />);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.getByText(/Registro de Incidencias y Observaciones \(RIO\) — ABC-123/)).toBeInTheDocument();
    const detail = screen.getByTestId('operational-record-detail');
    expect(detail).toHaveTextContent('QA Verificador');
    expect(detail).toHaveTextContent('15250 km');
    expect(detail).toHaveTextContent('8/16 líneas');
    expect(detail).toHaveTextContent('Puerta posterior floja');
    expect(detail).toHaveTextContent('Pendiente');
    expect(detail).toHaveTextContent('La puerta posterior no cierra bien');
  });

  it('muestra la subsanación de un RIO subsanado', () => {
    render(
      <OperationalRecordDetailModal
        record={makeRecord({ observationStatus: 'SUBSANADA', subsanacionAction: 'Se cambió la bisagra' })}
        vehiclePlate="ABC-123"
        onClose={vi.fn()}
      />,
    );
    expect(screen.getByTestId('operational-record-detail')).toHaveTextContent('Subsanada: Se cambió la bisagra');
  });

  it('indica cuando el registro no tiene más datos', () => {
    render(<OperationalRecordDetailModal record={makeRecord({ data: {} })} vehiclePlate="ABC-123" onClose={vi.fn()} />);
    expect(screen.getByTestId('operational-record-detail-empty')).toBeInTheDocument();
  });

  it('se cierra con el botón y con la X', () => {
    const onClose = vi.fn();
    render(<OperationalRecordDetailModal record={makeRecord()} vehiclePlate="ABC-123" onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    fireEvent.click(screen.getByLabelText('Cerrar detalle'));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('formatDetailValue / humanizeKey', () => {
  it('humaniza claves camelCase y snake_case', () => {
    expect(humanizeKey('tipoLimpieza')).toBe('Tipo limpieza');
    expect(humanizeKey('nombre_taller')).toBe('Nombre taller');
  });

  it('traduce estados B/M/NA y booleanos', () => {
    expect(formatDetailValue('B')).toBe('Buen estado');
    expect(formatDetailValue('M')).toBe('Mal estado');
    expect(formatDetailValue('N/A')).toBe('No aplica');
    expect(formatDetailValue(true)).toBe('Sí');
    expect(formatDetailValue(false)).toBe('No');
  });

  it('omite vacíos y aplana listas y objetos', () => {
    expect(formatDetailValue(null)).toBeNull();
    expect(formatDetailValue('  ')).toBeNull();
    expect(formatDetailValue(['a', '', 'b'])).toBe('a, b');
    expect(formatDetailValue({ puertaFrontal: 'B', luces: 'M' })).toBe('Puerta frontal: Buen estado · Luces: Mal estado');
  });

  it('muestra el combustible sin máximo inventado cuando el vehículo no lo tiene y con su propio máximo cuando sí', () => {
    const { rerender } = render(<OperationalRecordDetailModal record={makeRecord()} vehiclePlate="ABC-123" onClose={vi.fn()} />);
    expect(screen.getByTestId('operational-record-detail')).toHaveTextContent('8 líneas');
    expect(screen.getByTestId('operational-record-detail')).not.toHaveTextContent('/16');
    rerender(<OperationalRecordDetailModal record={makeRecord()} vehiclePlate="ABC-123" fuelMaxLines={10} onClose={vi.fn()} />);
    expect(screen.getByTestId('operational-record-detail')).toHaveTextContent('8/10 líneas');
  });
});
