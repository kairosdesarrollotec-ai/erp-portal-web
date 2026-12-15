import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { DestinationSelector } from './DestinationSelector';
import type { DestinationCatalogItem } from './destinations-client';

const listDestinationsMock = vi.fn();

vi.mock('./destinations-client', async () => {
  const actual = await vi.importActual<typeof import('./destinations-client')>('./destinations-client');
  return {
    ...actual,
    listDestinations: (...args: unknown[]) => listDestinationsMock(...args),
  };
});

vi.mock('../providers/firebase', () => ({
  getFirebaseAuth: () => ({
    currentUser: { getIdToken: vi.fn().mockResolvedValue('tok-dest') },
  }),
}));

const SAMPLE_ITEMS: DestinationCatalogItem[] = [
  {
    id: 'dest-huanta',
    province: 'Huanta',
    district: 'Huanta',
    distanceKm: 48,
    routeType: 'PISTA',
    allowAllVehicles: true,
  },
  {
    id: 'dest-vilcas',
    province: 'Vilcas Huamán',
    district: 'Vilcashuamán',
    distanceKm: 118,
    routeType: 'MIXTA',
    allowAllVehicles: false,
  },
  {
    id: 'dest-vischongo',
    province: 'Vilcas Huamán',
    district: 'Vischongo',
    distanceKm: null,
    routeType: 'TROCHA',
    allowAllVehicles: false,
  },
];

describe('DestinationSelector', () => {
  beforeEach(() => {
    listDestinationsMock.mockReset();
  });

  it('filtra por provincia y texto en tiempo real, muestra km (o km por confirmar) y tipo de ruta, y notifica isDirtRoad', async () => {
    listDestinationsMock.mockResolvedValue({
      items: SAMPLE_ITEMS,
      provinces: ['Huanta', 'Vilcas Huamán'],
    });
    const onChange = vi.fn();

    render(
      <DestinationSelector
        companyId="c1"
        branchId="b1"
        value=""
        destinationId={null}
        onChange={onChange}
      />,
    );

    const select = (await screen.findByRole('combobox', { name: /Destino del viaje/i })) as HTMLSelectElement;
    expect(select.innerHTML).toContain('Huanta (Huanta) — 48 km · Pista');
    expect(select.innerHTML).toContain('Vilcashuamán (Vilcas Huamán) — 118 km · Trocha y Pista');
    expect(select.innerHTML).toContain('Vischongo (Vilcas Huamán) — km por confirmar · Trocha');

    // Filtrar por provincia
    fireEvent.change(screen.getByLabelText('Provincia'), { target: { value: 'Vilcas Huamán' } });
    expect(select.innerHTML).not.toContain('Huanta (Huanta)');
    expect(select.innerHTML).toContain('Vischongo');

    // Filtrar por búsqueda de texto
    fireEvent.change(screen.getByLabelText('Buscar destino'), { target: { value: 'visch' } });
    expect(select.innerHTML).toContain('Vischongo');
    expect(select.innerHTML).not.toContain('Vilcashuamán (Vilcas Huamán)');

    // Elegir distrito de trocha
    fireEvent.change(select, { target: { value: 'dest-vischongo' } });
    expect(onChange).toHaveBeenCalledWith({
      destination: 'Vischongo (Vilcas Huamán)',
      destinationId: 'dest-vischongo',
      isDirtRoad: true,
      routeType: 'TROCHA',
      allowAllVehicles: false,
    });
  });

  it('permite elegir "Otro (texto libre)" y notifica { destination, destinationId: null }', async () => {
    listDestinationsMock.mockResolvedValue({
      items: SAMPLE_ITEMS,
      provinces: ['Huanta', 'Vilcas Huamán'],
    });
    const onChange = vi.fn();

    render(
      <DestinationSelector
        companyId="c1"
        branchId="b1"
        value=""
        destinationId={null}
        onChange={onChange}
      />,
    );

    const select = await screen.findByRole('combobox', { name: /Destino del viaje/i });
    fireEvent.change(select, { target: { value: '__OTHER__' } });

    const freeInput = screen.getByLabelText(/Destino del viaje/i);
    expect(freeInput.tagName).toBe('INPUT');
    fireEvent.change(freeInput, { target: { value: 'Cusco' } });
    expect(onChange).toHaveBeenLastCalledWith({ destination: 'Cusco', destinationId: null });
  });

  it('degrada limpiamente a texto libre cuando el catálogo falla o el valor guardado es legado', async () => {
    listDestinationsMock.mockRejectedValue(new Error('offline'));
    const onChange = vi.fn();

    render(
      <DestinationSelector
        companyId="c1"
        branchId="b1"
        value="Destino antiguo"
        destinationId={null}
        onChange={onChange}
      />,
    );

    await waitFor(() => expect(listDestinationsMock).toHaveBeenCalled());
    const input = screen.getByLabelText(/Destino del viaje/i) as HTMLInputElement;
    expect(input.value).toBe('Destino antiguo');
    fireEvent.change(input, { target: { value: 'Lima' } });
    expect(onChange).toHaveBeenCalledWith({ destination: 'Lima', destinationId: null });
  });
});
