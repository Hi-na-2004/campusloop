import axios from 'axios';
import { API_URL } from './config.js';

const api = axios.create({ baseURL: API_URL, withCredentials: true, timeout: 15000 });

let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

// Auth endpoints return 401/403 for normal reasons (wrong password, unverified email).
const AUTH_CALL = /\/auth\/(login|demo|signup|verify-otp|resend-otp|me)$/;

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    const code = err.response?.data?.code;
    const url = err.config?.url || '';
    const sessionLost = (status === 401 && !AUTH_CALL.test(url)) || (status === 403 && code === 'BANNED');
    if (sessionLost && onUnauthorized) onUnauthorized(code);
    return Promise.reject(err);
  }
);

export function errorMessage(err, fallback = 'Something went wrong. Try again.') {
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.code === 'ECONNABORTED') return 'The server took too long to respond. Try again.';
  if (err?.message === 'Network Error') return 'Cannot reach the server. Check your connection.';
  return fallback;
}

export default api;
