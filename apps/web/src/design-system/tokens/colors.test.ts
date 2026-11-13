import { describe, it, expect } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

function hexToRgb(hex: string): [number, number, number] {
  const cleanHex = hex.replace('#', '').trim();
  const fullHex = cleanHex.length === 3
    ? cleanHex.split('').map(c => c + c).join('')
    : cleanHex;
  const num = parseInt(fullHex, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function relativeLuminance(r: number, g: number, b: number): number {
  const [rs, gs, bs] = [r, g, b].map(c => {
    const val = c / 255;
    return val <= 0.04045 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function calculateContrastRatio(hex1: string, hex2: string): number {
  const [r1, g1, b1] = hexToRgb(hex1);
  const [r2, g2, b2] = hexToRgb(hex2);
  const l1 = relativeLuminance(r1, g1, b1);
  const l2 = relativeLuminance(r2, g2, b2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function extractCssVariables(cssContent: string): Record<string, string> {
  const variables: Record<string, string> = {};
  const varRegex = /(--[\w-]+)\s*:\s*([^;]+);/g;
  let match;
  while ((match = varRegex.exec(cssContent)) !== null) {
    variables[match[1]] = match[2].trim();
  }
  return variables;
}

describe('Design System Tokens — Clarity Royal (colors.css)', () => {
  const colorsCssPath = path.resolve(__dirname, 'colors.css');
  const cssContent = fs.readFileSync(colorsCssPath, 'utf-8');
  const tokens = extractCssVariables(cssContent);

  describe('Presencia y valores base de tokens KAIROS Clarity Royal', () => {
    it('debe definir las superficies luminosas y neutrales', () => {
      expect(tokens['--color-surface']).toBe('#FFFFFF');
      expect(tokens['--color-surface-low']).toBe('#F8FAFC');
      expect(tokens['--color-surface-container']).toBe('#F1F5F9');
      expect(tokens['--color-surface-border']).toBe('#E2E8F0');
      expect(tokens['--color-surface-hover']).toBe('#F8FAFC');
    });

    it('debe definir la tipografía basada en tinta Slate profunda', () => {
      expect(tokens['--color-ink']).toBe('#0F172A');
      expect(tokens['--color-ink-muted']).toBe('#475569');
      expect(tokens['--color-ink-subtle']).toBe('#64748B');
    });

    it('debe definir la identidad corporativa Morado Real (Clarity Royal)', () => {
      expect(tokens['--color-primary']).toBe('#631EC6');
      expect(tokens['--color-primary-hover']).toBe('#5710AE');
      expect(tokens['--color-primary-dark']).toBe('#3B0764');
      expect(tokens['--color-primary-subtle']).toBe('#F3E8FF');
    });

    it('debe definir los acentos e interacción Turquesa y Cyan Neón', () => {
      expect(tokens['--color-accent']).toBe('#0891B2');
      expect(tokens['--color-accent-hover']).toBe('#0E7490');
      expect(tokens['--color-accent-cyan']).toBe('#06B6D4');
      expect(tokens['--color-accent-neon']).toBe('#88F7FF');
      expect(tokens['--color-accent-bg']).toBe('#ECFEFF');
    });

    it('debe definir gradientes y sombras centralizadas de Clarity Royal (F-01)', () => {
      expect(tokens['--gradient-primary']).toBeDefined();
      expect(tokens['--gradient-primary-hover']).toBeDefined();
      expect(tokens['--gradient-brand']).toBeDefined();
      expect(tokens['--gradient-accent']).toBeDefined();
      expect(tokens['--gradient-hero']).toBeDefined();
      expect(tokens['--gradient-radial-glow']).toBeDefined();
      expect(tokens['--shadow-card']).toBeDefined();
      expect(tokens['--shadow-card-hover']).toBeDefined();
      expect(tokens['--shadow-sm']).toBeDefined();
      expect(tokens['--shadow-md']).toBeDefined();
      expect(tokens['--shadow-lg']).toBeDefined();
      expect(tokens['--shadow-xl']).toBeDefined();
      expect(tokens['--shadow-primary-sm']).toBeDefined();
      expect(tokens['--shadow-primary-lg']).toBeDefined();
      expect(tokens['--shadow-accent-sm']).toBeDefined();
      expect(tokens['--shadow-accent-md']).toBeDefined();
      expect(tokens['--shadow-error-sm']).toBeDefined();
      expect(tokens['--shadow-error-md']).toBeDefined();
      expect(tokens['--shadow-drawer']).toBeDefined();
    });

    it('debe definir capas translúcidas para interfaces oscuras y claras', () => {
      expect(tokens['--color-white-subtle']).toBe('rgba(255, 255, 255, 0.08)');
      expect(tokens['--color-white-hover']).toBe('rgba(255, 255, 255, 0.12)');
      expect(tokens['--color-white-active']).toBe('rgba(255, 255, 255, 0.18)');
      expect(tokens['--color-white-border']).toBe('rgba(255, 255, 255, 0.1)');
      expect(tokens['--color-accent-highlight']).toBe('rgba(6, 182, 212, 0.18)');
      expect(tokens['--color-error-highlight']).toBe('rgba(220, 38, 38, 0.18)');
      expect(tokens['--color-overlay-dark']).toBe('rgba(15, 23, 42, 0.6)');
    });

    it('debe mantener variables heredadas para compatibilidad hacia atrás', () => {
      expect(tokens['--color-border']).toBe('#E2E8F0');
      expect(tokens['--color-muted']).toBe('#64748B');
    });
  });

  describe('Cumplimiento de estándares de accesibilidad WCAG 2.2 (AA / AAA)', () => {
    it('Ink principal (#0F172A) debe superar ratio AAA (> 7:1) sobre superficies claras', () => {
      const ratioWhite = calculateContrastRatio(tokens['--color-ink'], tokens['--color-surface']);
      const ratioLow = calculateContrastRatio(tokens['--color-ink'], tokens['--color-surface-low']);
      expect(ratioWhite).toBeGreaterThanOrEqual(7.0);
      expect(ratioLow).toBeGreaterThanOrEqual(7.0);
      expect(ratioWhite).toBeCloseTo(17.85, 1);
    });

    it('Ink secundario (#475569) debe cumplir ratio AAA (> 7:1) sobre blanco', () => {
      const ratio = calculateContrastRatio(tokens['--color-ink-muted'], tokens['--color-surface']);
      expect(ratio).toBeGreaterThanOrEqual(7.0);
      expect(ratio).toBeCloseTo(7.58, 1);
    });

    it('Ink sutil (#64748B) debe cumplir ratio AA (> 4.5:1) sobre blanco', () => {
      const ratio = calculateContrastRatio(tokens['--color-ink-subtle'], tokens['--color-surface']);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
      expect(ratio).toBeCloseTo(4.76, 1);
    });

    it('Texto blanco (#FFFFFF) sobre Morado Primario (#631EC6) debe cumplir ratio AAA (> 7:1)', () => {
      const ratio = calculateContrastRatio('#FFFFFF', tokens['--color-primary']);
      expect(ratio).toBeGreaterThanOrEqual(7.0);
      expect(ratio).toBeCloseTo(8.29, 1);
    });

    it('Texto blanco (#FFFFFF) sobre Morado Hover (#5710AE) debe cumplir ratio AAA (> 7:1)', () => {
      const ratio = calculateContrastRatio('#FFFFFF', tokens['--color-primary-hover']);
      expect(ratio).toBeGreaterThanOrEqual(7.0);
      expect(ratio).toBeCloseTo(10.05, 1);
    });

    it('Cyan Neón (#88F7FF) sobre Morado Primario (#631EC6) debe cumplir al menos AA (> 4.5:1)', () => {
      const ratio = calculateContrastRatio(tokens['--color-accent-neon'], tokens['--color-primary']);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
      expect(ratio).toBeCloseTo(6.63, 1);
    });

    it('Cyan Neón (#88F7FF) sobre Morado Hover (#5710AE) debe cumplir ratio AAA (> 7:1)', () => {
      const ratio = calculateContrastRatio(tokens['--color-accent-neon'], tokens['--color-primary-hover']);
      expect(ratio).toBeGreaterThanOrEqual(7.0);
      expect(ratio).toBeCloseTo(8.03, 1);
    });

    it('Cyan Hover de texto (#0E7490) sobre superficie blanca (#FFFFFF) debe cumplir ratio AA (> 4.5:1)', () => {
      const ratio = calculateContrastRatio(tokens['--color-accent-hover'], tokens['--color-surface']);
      expect(ratio).toBeGreaterThanOrEqual(4.5);
      expect(ratio).toBeCloseTo(5.36, 1);
    });

    it('Acento operativo (#0891B2) debe cumplir ratio de componentes UI (> 3:1) sobre blanco', () => {
      const ratio = calculateContrastRatio(tokens['--color-accent'], tokens['--color-surface']);
      expect(ratio).toBeGreaterThanOrEqual(3.0);
      expect(ratio).toBeCloseTo(3.68, 1);
    });

    it('Estados semánticos deben cumplir ratio AA (> 4.5:1) sobre fondo blanco', () => {
      const successRatio = calculateContrastRatio(tokens['--color-success'], tokens['--color-surface']);
      const warningRatio = calculateContrastRatio(tokens['--color-warning'], tokens['--color-surface']);
      const errorRatio = calculateContrastRatio(tokens['--color-error'], tokens['--color-surface']);
      const infoRatio = calculateContrastRatio(tokens['--color-info'], tokens['--color-surface']);

      expect(successRatio).toBeGreaterThanOrEqual(4.5);
      expect(warningRatio).toBeGreaterThanOrEqual(4.5);
      expect(errorRatio).toBeGreaterThanOrEqual(4.5);
      expect(infoRatio).toBeGreaterThanOrEqual(4.5);
    });
  });

  describe('Consumo de Tokens en CSS Modules (F-01 Remediado)', () => {
    const modulesToCheck = [
      '../../app/auth/LoginScreen.module.css',
      '../../app/dashboard/DashboardScreen.module.css',
      '../../app/fleet/FleetListScreen.module.css',
      '../../app/modules/ModuleHubScreen.module.css',
      '../../app/reservations/ReservationDetailScreen.module.css',
      '../../app/reservations/ReservationsListScreen.module.css',
      '../../app/router/AuthenticatedLayout.module.css',
      '../../app/shared/AppHeader.module.css',
      '../../app/shared/AppSidebar.module.css',
      '../components/Button/Button.module.css',
      '../components/StatusBadge/StatusBadge.module.css',
      '../../app/admin/AdminUsersScreen.module.css',
      '../../app/admin/AuditEventsScreen.module.css',
      '../../app/admin/DocumentTemplatesScreen.module.css',
      '../../app/admin/DocumentTemplateWizard.module.css',
      '../../app/admin/NotificationTemplatesScreen.module.css',
      '../../app/admin/ReservationDepositPolicyScreen.module.css',
      '../../app/admin/RolePermissionMatrixScreen.module.css',
      '../../app/profile/UserProfileScreen.module.css',
      // Lote 2: Clientes, Incidencias, Pagos y Consultas
      '../../app/customers/CustomersListScreen.module.css',
      '../../app/customers/CustomerDetailScreen.module.css',
      '../../app/customers/NewCustomerModal.module.css',
      '../../app/incidents/IncidentBadges.module.css',
      '../../app/incidents/IncidentsListScreen.module.css',
      '../../app/incidents/IncidentDetailScreen.module.css',
      '../../app/incidents/IncidentDialog.module.css',
      '../../app/payments/DepositBadges.module.css',
      '../../app/payments/DepositsListScreen.module.css',
      '../../app/payments/DepositDetailScreen.module.css',
      '../../app/payments/RegisterAdjustmentDialog.module.css',
      '../../app/inquiries/InquiriesListScreen.module.css',
      '../../app/inquiries/InquiryVehiclesScreen.module.css',
      '../../app/inquiries/NewInquiryScreen.module.css',
      '../../app/inquiries/InquiryDetailScreen.module.css',
      '../../app/rentals/RentalsListScreen.module.css',
      '../../app/rentals/RentalWizardShell.module.css',
      '../../app/rentals/RentalStageForms.module.css',
      '../../app/rentals/SeriousBreachModal.module.css',
      '../../app/rentals/ActiveRentalScreen.module.css',
      '../../app/rentals/NewRentalScreen.module.css',
      '../../app/returns/ReturnsListScreen.module.css',
      '../../app/returns/ReturnFlowShell.module.css',
      '../../app/returns/ReturnForms.module.css',
      '../../app/returns/ReturnAlerts.module.css',
      '../../app/returns/CustomerRiskBadge.module.css',
      '../../app/returns/ZoneComparator.module.css',
      '../../app/returns/SignaturePad.module.css',
      '../../app/hr-administration/HrDialog.module.css',
      '../../app/hr-administration/HrFlow.module.css',
      '../../app/hr-administration/EmployeeFileScreen.module.css',
      '../../app/recruitment/RecruitmentDialog.module.css',
      '../../app/recruitment/RecruitmentFlow.module.css',
      '../../app/recruitment/CandidatesBoardScreen.module.css',
      '../../app/recruitment/CandidateFileScreen.module.css',
      '../../app/recruitment/VacanciesListScreen.module.css',
      '../../app/recruitment/VacancyProfileScreen.module.css',
      '../../app/recruitment/NewVacancyDialog.module.css',
      '../../app/rentals/RentalFileScreen.module.css',
      '../../app/reporting/RentalControlsScreen.module.css',
      '../../app/reporting/ReportsDashboardScreen.module.css',
      '../../app/reporting/OperationalFeed.module.css',
    ];

    it('ningún módulo CSS modificado debe tener colores hex directos fuera de var(...)', () => {
      const violations: string[] = [];

      for (const relativePath of modulesToCheck) {
        const fullPath = path.resolve(__dirname, relativePath);
        if (!fs.existsSync(fullPath)) continue;
        const fileContent = fs.readFileSync(fullPath, 'utf-8');
        const lines = fileContent.split('\n');

        lines.forEach((line, idx) => {
          const withoutComment = line.replace(/\/\*[\s\S]*?\*\//g, '').trim();
          let stripped = withoutComment;
          while (/var\([^()]*\)/.test(stripped)) {
            stripped = stripped.replace(/var\([^()]*\)/g, 'VAR');
          }
          const rawHex = stripped.match(/#[0-9a-fA-F]{3,8}\b/g);
          if (rawHex) {
            violations.push(`${relativePath}:${idx + 1} (${rawHex.join(', ')})`);
          }
        });
      }

      expect(violations).toEqual([]);
    });

    it('ningún módulo CSS modificado debe tener declaraciones directas rgba(...) o rgb(...) fuera de var(...)', () => {
      const violations: string[] = [];

      for (const relativePath of modulesToCheck) {
        const fullPath = path.resolve(__dirname, relativePath);
        if (!fs.existsSync(fullPath)) continue;
        const fileContent = fs.readFileSync(fullPath, 'utf-8');
        const lines = fileContent.split('\n');

        lines.forEach((line, idx) => {
          const withoutComment = line.replace(/\/\*[\s\S]*?\*\//g, '').trim();
          if (/rgba?\s*\(/i.test(withoutComment)) {
            violations.push(`${relativePath}:${idx + 1} -> ${withoutComment}`);
          }
        });
      }

      expect(violations).toEqual([]);
    });

    it('ningún módulo CSS modificado debe tener sombras box-shadow directas fuera de var(...) o palabras clave', () => {
      const violations: string[] = [];

      for (const relativePath of modulesToCheck) {
        const fullPath = path.resolve(__dirname, relativePath);
        if (!fs.existsSync(fullPath)) continue;
        const fileContent = fs.readFileSync(fullPath, 'utf-8');
        const lines = fileContent.split('\n');

        lines.forEach((line, idx) => {
          const withoutComment = line.replace(/\/\*[\s\S]*?\*\//g, '').trim();
          const bsMatch = withoutComment.match(/box-shadow\s*:\s*([^;]+);?/);
          if (bsMatch) {
            const val = bsMatch[1].trim();
            const isAllowed =
              /^(none|inherit|initial|unset)$/.test(val) ||
              /^var\(--[\w-]+\)$/.test(val) ||
              /^inset\s+[\d\w\s.]+\s+var\(--[\w-]+\)$/.test(val);
            if (!isAllowed) {
              violations.push(`${relativePath}:${idx + 1} -> ${val}`);
            }
          }
        });
      }

      expect(violations).toEqual([]);
    });
  });
});
