import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

export const api = axios.create({ baseURL: BASE_URL });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('wp_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('wp_token');
      localStorage.removeItem('wp_user');
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(err);
  }
);

// ---- Auth ----
export const login = (email, password) => api.post('/auth/login', { email, password });
export const me = () => api.get('/auth/me');
export const registerUser = (payload) => api.post('/auth/register', payload);

// ---- Devices ----
export const listDevices = () => api.get('/devices');
export const getDevice = (id) => api.get(`/devices/${id}`);
export const createDevice = (payload) => api.post('/devices', payload);
export const setPump = (id, on) => api.post(`/devices/${id}/pump`, { on });
export const setValve = (id, open) => api.post(`/devices/${id}/valve`, { open });
export const setMode = (id, mode) => api.post(`/devices/${id}/mode`, { mode });
export const setThreshold = (id, turbidity_threshold) =>
  api.post(`/devices/${id}/threshold`, { turbidity_threshold });
export const restartDevice = (id) => api.post(`/devices/${id}/restart`);
export const triggerOta = (id, payload) => api.post(`/devices/${id}/ota`, payload);
export const getDeviceLogs = (id) => api.get(`/devices/${id}/logs`);
export const getMaintenance = (id) => api.get(`/devices/${id}/maintenance`);
export const addMaintenance = (id, payload) => api.post(`/devices/${id}/maintenance`, payload);

// ---- Sensors / Analytics ----
export const getSeries = (deviceId, metric, params) =>
  api.get(`/sensors/${deviceId}/${metric}`, { params });
export const exportCsvUrl = (deviceId, type, params) => {
  const q = new URLSearchParams(params).toString();
  return `${BASE_URL}/sensors/${deviceId}/export.csv?type=${type}&${q}`;
};

// ---- Alerts ----
export const listAlerts = (params) => api.get('/alerts', { params });
export const resolveAlert = (id) => api.post(`/alerts/${id}/resolve`);

// ---- Commands ----
export const listCommands = (params) => api.get('/commands', { params });

// ---- Users ----
export const listUsers = () => api.get('/users');
export const updateUser = (id, payload) => api.patch(`/users/${id}`, payload);
export const deleteUser = (id) => api.delete(`/users/${id}`);
