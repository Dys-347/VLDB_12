import axios, { type AxiosInstance, type AxiosResponse } from 'axios';
import { getStoredToken, clearStoredToken } from '../components/authStorage';

const request: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || '',
  timeout: 15000,
});

request.interceptors.request.use((config) => {
  const token =
    getStoredToken() ||
    localStorage.getItem('maxv_access_token') ||
    localStorage.getItem('access_token') ||
    localStorage.getItem('token');
  if (token && config.headers) {
    const headers = config.headers as Record<string, string>;
    headers.Authorization = `Bearer ${token}`;
    headers['x-auth-token'] = token;
  }
  return config;
});

request.interceptors.response.use(
  (response: AxiosResponse) => response.data,
  (error) => {
    if (error.response?.status === 401) {
      clearStoredToken();
      window.dispatchEvent(new CustomEvent('wrj:auth-session-invalidated'));
    }
    return Promise.reject(error);
  }
);

export default request;