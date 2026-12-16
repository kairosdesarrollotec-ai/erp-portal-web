import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PermissionModuleTable } from './PermissionModuleTable';

describe('PermissionModuleTable', () => {
  it('muestra el nombre en español del módulo y la cantidad de permisos marcados', () => {
    render(
      <PermissionModuleTable module="FLEET" allowedCount={3} defaultOpen>
        <table />
      </PermissionModuleTable>,
    );
    expect(screen.getByText('Flota')).toBeInTheDocument();
    expect(screen.getByText('3 permisos marcados')).toBeInTheDocument();
    expect(screen.getByTestId('permission-module-FLEET')).toHaveAttribute('open');
  });

  it('un módulo desconocido usa su código y puede quedar colapsado', () => {
    render(
      <PermissionModuleTable module="OTRO" allowedCount={0} defaultOpen={false}>
        <table />
      </PermissionModuleTable>,
    );
    expect(screen.getByText('OTRO')).toBeInTheDocument();
    expect(screen.getByTestId('permission-module-OTRO')).not.toHaveAttribute('open');
  });
});
