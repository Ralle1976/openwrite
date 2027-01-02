export type Headers = Record<string, string>;

export const NGINX_HEADERS_PATH: string;
export const NGINX_CSP_MAP_PATH: string;
export const HEADERS_FILE_PATH: string;
export const DOCUMENT_PATHS: string[];

export function parseNginxHeaders(text: string): Headers;
export function parseNginxMap(text: string): { variable: string; entries: Record<string, string> };
export function nginxHeadersFor(pathname: string, headersText: string, mapText: string): Headers;
export function parseHeadersFile(text: string): Record<string, Headers>;
export function headersFileHeadersFor(pathname: string, text: string): Headers;
export function readDeliveryConfig(rootDir?: string): {
  nginxHeaders: string;
  nginxMap: string;
  headersFile: string;
};
