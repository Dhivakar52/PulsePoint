
import axios, {
    type AxiosInstance,
    type InternalAxiosRequestConfig,
} from 'axios';

import { getApiUrl } from '@/config/appConfig';
import { useAuthStore } from '@/store/useAuthStore';

const axiosInstance: AxiosInstance = axios.create({
    timeout: 30000,
    headers: {
        'Content-Type': 'application/json',
    },
});

export function initializeApiConfig(apiUrl: string): void {
    axiosInstance.defaults.baseURL = apiUrl;
}

const excludedApis: string[] = [
    '/Token',
    '/api/login',
    '/api/generateotp',
    '/api/validateotp',
    '/api/updateuserpassword',
];

function extractPathname(url?: string): string {
    if (!url) return '';

    try {
        if (/^https?:\/\//i.test(url)) {
            return new URL(url).pathname.toLowerCase();
        }
    } catch {
        // Fall back to relative URL extraction
    }

    const cleanUrl = url
        .split('?')[0]
        .split('#')[0]
        .trim()
        .toLowerCase();

    return cleanUrl.startsWith('/')
        ? cleanUrl
        : `/${cleanUrl}`;
}

function isExcludedUrl(url?: string): boolean {
    if (!url) return false;

    const path = extractPathname(url);

    return excludedApis.some((excluded) => {
        const normalized = excluded.toLowerCase();

        return (
            path === normalized ||
            path === `${normalized}/`
        );
    });
}

function removeAuthHeader(
    config: InternalAxiosRequestConfig
): void {
    if (!config.headers) return;

    config.headers.delete('Authorization');
}

function getAuthToken(): string | null {
    if (typeof window === 'undefined') {
        return null;
    }

    const token = useAuthStore.getState().authToken;

    if (!token || typeof token !== 'string') {
        return null;
    }

    return token
        .trim()
        .replace(/^Bearer\s+/i, '')
        .trim() || null;
}

axiosInstance.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {

        // Set runtime BaseURL
        if (!config.baseURL) {
            config.baseURL = getApiUrl();
        }

        // Public APIs - No Authorization
        if (isExcludedUrl(config.url)) {
            removeAuthHeader(config);
        } else {
            // Protected APIs: preserve an explicit per-request Authorization header
            // (e.g., during login before the token is committed to the store).
            const hasExplicitAuth = Boolean(config.headers?.get('Authorization'));
            const token = getAuthToken();

            if (hasExplicitAuth) {
                // Keep caller-provided Authorization header
            } else if (token) {
                config.headers.set(
                    'Authorization',
                    `Bearer ${token}`
                );
            } else {
                removeAuthHeader(config);

                if (import.meta.env.DEV) {
                    console.warn(
                        `[AxiosAuth] Request without token: ${config.url}`
                    );
                }
            }
        }

        return config;
    },
    (error) => Promise.reject(error)
);

axiosInstance.interceptors.response.use(
    (response) => {

        if (
            typeof response.data === 'string' &&
            response.data.trim() !== ''
        ) {
            const trimmed = response.data.trim();

            if (
                trimmed.startsWith('{') ||
                trimmed.startsWith('[')
            ) {
                try {
                    response.data = JSON.parse(trimmed);
                } catch {
                    // Keep original response
                }
            }
        }

        return response;
    },

    (error) => {

        // Unauthorized (preserve expired-session handling for protected endpoints;
        // do not reload away from auth flows when login/OTP validation returns 401)
        if (error.response?.status === 401 && !isExcludedUrl(error.config?.url)) {
            useAuthStore.getState().logout();

            if (typeof window !== 'undefined') {
                if (
                    window.location.pathname !== '/login' &&
                    window.location.pathname !== '/'
                ) {
                    window.location.href = '/';
                }
            }
        }

        return Promise.reject(error);
    }
);

export default axiosInstance;
