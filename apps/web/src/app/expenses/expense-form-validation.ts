import {
  categoryRequiresVehicle,
  validateAmount,
  validateDescription,
  validateExpenseDate,
  validateVoucherFile,
  type ExpenseCategoryGroup,
  type ExpensePaymentMethod,
} from './expense-domain';

export interface ExpenseFormValues {
  categoryId: string;
  amount: string;
  expenseDate: string;
  description: string;
  provider: string;
  paymentMethod: ExpensePaymentMethod | '';
  operationNumber: string;
  vehicleId: string;
  voucher: File | null;
}

export type ExpenseFormErrors = Partial<Record<'categoryId' | 'amount' | 'expenseDate' | 'description' | 'vehicleId' | 'voucher', string>>;

type CategoryRule = { group: ExpenseCategoryGroup; requiresVehicle: boolean } | undefined;

/** Validaciones de GAS-02 (BR-GAS-002..005): categoría, monto, fecha, descripción, vehículo condicional y comprobante. */
export function validateExpenseForm(values: ExpenseFormValues, category: CategoryRule, today?: string): ExpenseFormErrors {
  const errors: ExpenseFormErrors = {};
  if (!values.categoryId) errors.categoryId = 'Elige la categoría del gasto.';
  const amount = validateAmount(values.amount);
  if (amount) errors.amount = amount;
  const date = validateExpenseDate(values.expenseDate, today);
  if (date) errors.expenseDate = date;
  const description = validateDescription(values.description);
  if (description) errors.description = description;
  if (categoryRequiresVehicle(category) && !values.vehicleId) {
    errors.vehicleId = 'Esta categoría exige elegir el vehículo.';
  }
  const voucher = validateVoucherFile(values.voucher);
  if (voucher) errors.voucher = voucher;
  return errors;
}
