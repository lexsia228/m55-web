export function usePathname(): string {
  return '/core';
}

export function useSearchParams(): URLSearchParams {
  return new URLSearchParams();
}

export function useRouter() {
  return { push: () => {}, replace: () => {}, refresh: () => {} };
}