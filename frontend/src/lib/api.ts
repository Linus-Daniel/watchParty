import axios from 'axios';

export const backendOrigin = process.env.NEXT_PUBLIC_BACKEND_ORIGIN?.replace(/\/$/, '') ?? (process.env.NODE_ENV === 'development' ? 'http://localhost:5000' : '');
const api = axios.create({ baseURL: `${backendOrigin}/api`, timeout: 12000 });
api.interceptors.request.use(config => {
  const token = localStorage.getItem('token');
  if (token && !config.headers.Authorization) config.headers.Authorization = `Bearer ${token}`;
  return config;
});
api.interceptors.response.use(response => response, error => {
  const token = localStorage.getItem('token');
  if (token && error.response?.status === 401 && error.config?.headers?.Authorization === `Bearer ${token}`) {
    localStorage.removeItem('token'); localStorage.removeItem('user');
    window.dispatchEvent(new Event('session:expired'));
  }
  return Promise.reject(error);
});
export function errorText(error: unknown): string {
  return (axios.isAxiosError(error) && error.response?.data?.message) || (error instanceof Error ? error.message : 'Request failed');
}
export default api;
