export interface NewsNotice {
  title: string;
  message: string;
}

const listeners = new Set<(notice: NewsNotice) => void>();

export function subscribeNewsNotice(listener: (notice: NewsNotice) => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function showNewsNotice(title: string, message: string) {
  for (const listener of listeners) listener({ title, message });
}
