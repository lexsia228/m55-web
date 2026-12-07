export default {};
export const useUser = () => ({ user: null, isLoaded: true });
export const useAuth = () => ({ userId: null, isLoaded: true });
export const useSearchParams = () => new URLSearchParams();
export const track = () => {};