import { getUploadRule, type UploadRuleCategory } from './upload-rules';

export interface UploadHintProps {
  category: UploadRuleCategory;
  className?: string;
}

/**
 * Muestra entre paréntesis los requisitos de formato, peso máximo y duración mínima
 * obtenidos desde la fuente única `upload-rules`.
 */
export function UploadHint({ category, className }: UploadHintProps) {
  const rule = getUploadRule(category);
  return (
    <span className={className} data-testid={`upload-hint-${category}`}>
      {rule.hint}
    </span>
  );
}
