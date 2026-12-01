export type PasswordGuideline = {
  label: string;
  met: boolean;
};

export function getPasswordGuidelines(password: string): PasswordGuideline[] {
  return [
    { label: 'Al menos 8 caracteres', met: password.length >= 8 },
    {
      label: 'Incluye una mayúscula y una minúscula',
      met: /[A-Z]/.test(password) && /[a-z]/.test(password),
    },
    { label: 'Incluye un número', met: /\d/.test(password) },
  ];
}
