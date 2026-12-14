import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, renderHook } from '@testing-library/react';
import { ResponsibleFilter } from './ResponsibleFilter';
import { useResponsibleOptions } from './useResponsibleOptions';

const canViewMock = vi.fn(() => true);
vi.mock('./useCanViewActors', () => ({ useCanViewActors: () => canViewMock() }));

const options = [
  { id: 'u1', name: 'Ana Pérez' },
  { id: 'u2', name: 'Luis Soto' },
];

describe('ResponsibleFilter', () => {
  beforeEach(() => canViewMock.mockReturnValue(true));

  it('sin AUDIT.VIEW_ACTORS no se muestra', () => {
    canViewMock.mockReturnValue(false);
    render(<ResponsibleFilter value="" options={options} onChange={() => undefined} />);
    expect(screen.queryByLabelText('Filtrar por responsable')).not.toBeInTheDocument();
  });

  it('lista a las personas y avisa la elegida', () => {
    const onChange = vi.fn();
    render(<ResponsibleFilter value="" options={options} onChange={onChange} />);
    expect(screen.getByRole('option', { name: 'Todos los responsables' })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Filtrar por responsable'), { target: { value: 'u2' } });
    expect(onChange).toHaveBeenCalledWith('u2');
  });
});

describe('useResponsibleOptions', () => {
  it('acumula responsables entre cargas, ordena por nombre y usa «Sin registro» sin nombre', () => {
    const first = [
      { createdBy: 'u2', createdByName: 'Luis Soto' },
      { createdBy: 'u3', createdByName: null },
      { createdBy: null, createdByName: null },
    ];
    const { result, rerender } = renderHook(({ rows }) => useResponsibleOptions(rows), { initialProps: { rows: first } });
    expect(result.current.map((o) => o.name)).toEqual(['Luis Soto', 'Sin registro']);
    rerender({ rows: [{ createdBy: 'u1', createdByName: 'Ana Pérez' }] });
    expect(result.current.map((o) => o.name)).toEqual(['Ana Pérez', 'Luis Soto', 'Sin registro']);
  });

  it('formatea correo · nombre desde createdByEmail y registradoPor manteniendo el id', () => {
    const rows = [
      { createdBy: 'u1', createdByEmail: 'ana@veloxrent.pe', createdByName: 'Ana Pérez' },
      { registradoPor: { id: 'u2', correo: 'admin@veloxrent.pe', nombre: 'admin@veloxrent.pe' } },
    ];
    const { result } = renderHook(() => useResponsibleOptions(rows));
    expect(result.current).toEqual([
      { id: 'u2', name: 'admin@veloxrent.pe' },
      { id: 'u1', name: 'ana@veloxrent.pe · Ana Pérez' },
    ]);
  });
});
