import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ChecklistResponsibilitySection } from './ChecklistResponsibilitySection';
import type { ResponsibilityDocumentDraft } from './return-session-draft';

describe('ChecklistResponsibilitySection (PROP-015b / Admin -> Plantillas)', () => {
  const baseDoc: ResponsibilityDocumentDraft = {
    signerName: 'Juan Perez',
    signerIsHolder: true,
    signerRelationToHolder: '',
    signatureData: '',
  };

  it('si hay documentUrl, muestra nombre, versión y enlace "Abrir documento (PDF)" con target="_blank" y rel="noopener noreferrer"', () => {
    render(
      <ChecklistResponsibilitySection
        doc={baseDoc}
        docComplete={false}
        updateDoc={vi.fn()}
        template={{
          type: 'RETURN_RESPONSIBILITY',
          name: 'Documento de Responsabilidad VeloxRent',
          version: 2,
          documentUrl: 'https://storage.googleapis.com/test-bucket/doc-v2.pdf',
          documentFormat: 'pdf',
          content: '',
        }}
        templateError={null}
      />,
    );

    expect(screen.getByText(/Documento de Responsabilidad VeloxRent/)).toBeInTheDocument();
    expect(screen.getByText(/\(v2\)/)).toBeInTheDocument();

    const link = screen.getByRole('link', { name: /Abrir documento \(PDF\)/i });
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute('href', 'https://storage.googleapis.com/test-bucket/doc-v2.pdf');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');

    // No debe renderizar el <pre> cuando hay documentUrl y content está vacío
    expect(document.querySelector('pre')).not.toBeInTheDocument();
  });

  it('si no hay documentUrl pero hay content, mantiene el <pre> con el texto', () => {
    const legacyText = 'Contenido contractual en texto plano para firma';
    render(
      <ChecklistResponsibilitySection
        doc={baseDoc}
        docComplete={false}
        updateDoc={vi.fn()}
        template={{
          type: 'RETURN_RESPONSIBILITY',
          name: 'Plantilla Antigua',
          version: 1,
          documentUrl: null,
          documentFormat: null,
          content: legacyText,
        }}
        templateError={null}
      />,
    );

    expect(screen.getByText(/Plantilla Antigua/)).toBeInTheDocument();
    const pre = document.querySelector('pre');
    expect(pre).toBeInTheDocument();
    expect(pre?.textContent).toBe(legacyText);
    expect(screen.queryByRole('link', { name: /Abrir documento/i })).not.toBeInTheDocument();
  });

  it('si hay error, muestra el mensaje de error del API cuando exista (ej. 404)', () => {
    const apiError = 'No hay plantilla vigente de responsabilidad por devolución para esta empresa.';
    render(
      <ChecklistResponsibilitySection
        doc={baseDoc}
        docComplete={false}
        updateDoc={vi.fn()}
        template={null}
        templateError={apiError}
      />,
    );

    const alert = screen.getByRole('alert');
    expect(alert).toBeInTheDocument();
    expect(alert.textContent).toContain(apiError);
    expect(screen.queryByText(/Abrir documento/i)).not.toBeInTheDocument();
  });

  it('H-04: no duplica la versión si el título de la plantilla ya incluye v1 o versión 1', () => {
    const { rerender } = render(
      <ChecklistResponsibilitySection
        doc={baseDoc}
        docComplete={false}
        updateDoc={vi.fn()}
        template={{
          type: 'RETURN_RESPONSIBILITY',
          name: 'Plantilla de responsabilidad v1',
          version: 1,
          documentUrl: null,
          documentFormat: null,
          content: 'Texto',
        }}
        templateError={null}
      />,
    );

    expect(screen.getByText('Plantilla de responsabilidad v1')).toBeInTheDocument();
    expect(screen.queryByText(/v1 \(v1\)/)).not.toBeInTheDocument();

    rerender(
      <ChecklistResponsibilitySection
        doc={baseDoc}
        docComplete={false}
        updateDoc={vi.fn()}
        template={{
          type: 'RETURN_RESPONSIBILITY',
          name: 'Plantilla de responsabilidad (v1)',
          version: 1,
          documentUrl: null,
          documentFormat: null,
          content: 'Texto',
        }}
        templateError={null}
      />,
    );

    expect(screen.getByText('Plantilla de responsabilidad (v1)')).toBeInTheDocument();
    expect(screen.queryByText(/\(v1\) \(v1\)/)).not.toBeInTheDocument();
  });
});
