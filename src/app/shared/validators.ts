import { AbstractControl, ValidationErrors } from '@angular/forms';

// Form group validator: the fields "password" and "confirmation" must be equal when both are filled
export function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const password = group.get('password')?.value;
  const confirmation = group.get('confirmation')?.value;
  return password && confirmation && password !== confirmation ? { passwordMismatch: true } : null;
}
