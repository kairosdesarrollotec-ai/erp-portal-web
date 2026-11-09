import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useForm } from 'react-hook-form';
import { VehiclePricingSection } from './VehiclePricingSection';
import type { VehicleFormValues } from './NewVehicleModal';
import type { FleetVehicle } from './fleet-client';

function Harness({
  isEditMode = false,
  vehicle = null,
}: {
  isEditMode?: boolean;
  vehicle?: FleetVehicle | null;
}) {
  const {
    register,
    formState: { errors },
  } = useForm<VehicleFormValues>({
    defaultValues: {
      depositMinimum: vehicle?.depositMinimum != null ? String(vehicle.depositMinimum) : undefined,
      passengerCapacity: vehicle?.passengerCapacity != null ? String(vehicle.passengerCapacity) : undefined,
      fuelPrice: vehicle?.fuelPrice != null ? String(vehicle.fuelPrice) : undefined,
      rateNormal: vehicle?.rateNormal != null ? String(vehicle.rateNormal) : undefined,
      ratePlus: vehicle?.ratePlus != null ? String(vehicle.ratePlus) : undefined,
      rateLibre: vehicle?.rateLibre != null ? String(vehicle.rateLibre) : undefined,
      fuelPenaltyPerLine: vehicle?.fuelPenaltyPerLine != null ? String(vehicle.fuelPenaltyPerLine) : undefined,
    },
  });

  return (
    <form>
      <VehiclePricingSection
        register={register}
        errors={errors}
        isSubmitting={false}
        isEditMode={isEditMode}
        vehicle={vehicle}
      />
    </form>
  );
}

describe('VehiclePricingSection (O-46)', () => {
  it('muestra placeholders descriptivos ("Ej. ...") en los campos de tarifas y precios', () => {
    render(<Harness isEditMode={false} />);

    expect(screen.getByPlaceholderText('Ej. 500.00')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ej. 5')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ej. 4.50')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ej. 250.00')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ej. 280.00')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ej. 320.00')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('Ej. 35.00')).toBeInTheDocument();
  });

  it('en modo creación (sin valor previo), muestra el texto de ayuda para campos opcionales', () => {
    render(<Harness isEditMode={false} vehicle={null} />);

    const hints = screen.getAllByText('Si no lo sabe, se le avisará al reservar o alquilar este vehículo.');
    expect(hints.length).toBeGreaterThan(0);
  });

  it('en modo edición con valores ya configurados, oculta el texto de ayuda de garantía y combustible', () => {
    const existingVehicle: Partial<FleetVehicle> = {
      depositMinimum: 800,
      fuelPrice: 4.5,
      passengerCapacity: 5,
      rateNormal: 250,
    };

    render(<Harness isEditMode={true} vehicle={existingVehicle as FleetVehicle} />);

    expect(screen.queryByText('Si no lo sabe, se le avisará al reservar o alquilar este vehículo.')).not.toBeInTheDocument();
  });

  it('marca el campo multa de combustible por linea como obligatorio con asterisco', () => {
    render(<Harness isEditMode={false} />);

    expect(screen.getByText(/Multa combustible por línea \(S\/\) \*/)).toBeInTheDocument();
  });
});
