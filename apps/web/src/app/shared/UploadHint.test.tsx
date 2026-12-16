import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { UploadHint } from './UploadHint';
import {
  formatFileTooLargeError,
  formatVideoTooShortError,
  getUploadRule,
  validateFileAgainstRule,
} from './upload-rules';

describe('UploadHint y upload-rules (Bloque B)', () => {
  it('muestra los requisitos exactos de fotos con PNG, videos con mínimo 5 min y documentos', () => {
    render(
      <div>
        <UploadHint category="RENTAL_EVIDENCE_PHOTO" />
        <UploadHint category="RENTAL_EVIDENCE_VIDEO" />
        <UploadHint category="STEP3_ATTACHMENT" />
        <UploadHint category="RETURN_EVIDENCE_VIDEO" />
      </div>,
    );

    expect(screen.getByTestId('upload-hint-RENTAL_EVIDENCE_PHOTO')).toHaveTextContent(
      '(JPG, PNG o WebP · máx. 12 MB)',
    );
    expect(screen.getByTestId('upload-hint-RENTAL_EVIDENCE_VIDEO')).toHaveTextContent(
      '(MP4 o WebM · máx. 200 MB · mínimo 5 min)',
    );
    expect(screen.getByTestId('upload-hint-STEP3_ATTACHMENT')).toHaveTextContent(
      '(PDF, JPG, PNG o WebP · máx. 12 MB)',
    );
    expect(screen.getByTestId('upload-hint-RETURN_EVIDENCE_VIDEO')).toHaveTextContent(
      '(MP4 o WebM · máx. 200 MB · mínimo 5 min)',
    );
  });

  it('acepta PNG en fotos de evidencia de entrega y devolución y valida tamaño/duración con el valor real', () => {
    expect(getUploadRule('RENTAL_EVIDENCE_PHOTO').mimeTypes).toContain('image/png');
    expect(getUploadRule('RETURN_EVIDENCE_PHOTO').mimeTypes).toContain('image/png');
    expect(validateFileAgainstRule({ type: 'image/png', size: 2 * 1024 * 1024 }, 'RENTAL_EVIDENCE_PHOTO')).toBeNull();
    expect(validateFileAgainstRule({ type: 'image/png', size: 18 * 1024 * 1024 }, 'RENTAL_EVIDENCE_PHOTO')).toBe(
      'Pesa 18 MB; el máximo es 12 MB.',
    );
    expect(formatFileTooLargeError(18 * 1024 * 1024, 12 * 1024 * 1024)).toBe('Pesa 18 MB; el máximo es 12 MB.');
    expect(formatVideoTooShortError(6, 300)).toBe('El video duró 0:06; el mínimo es 5:00.');
  });
});
