const wholeUf = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 });
const preciseUf = new Intl.NumberFormat('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatUF(value: number, precise = false): string {
  return (precise ? preciseUf : wholeUf).format(value);
}

export function formatDate(value?: string): string {
  if (!value) return 'Sin fecha registrada';
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return 'Sin fecha registrada';
  return new Intl.DateTimeFormat('es-CL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function getProgress(current: number, target: number): number {
  if (target <= 0) return 0;
  return Math.min(Math.max(current / target, 0), 1);
}

export function getInitials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
}
