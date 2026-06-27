// Pure: extract the OAuth `code` from a redirect URL (query or fragment).
// Dependency-free so it unit-tests without RN/expo mocks.
export function extractCode(url: string): string | null {
  const m = url.match(/[?&#]code=([^&#]+)/);
  return m ? decodeURIComponent(m[1]) : null;
}
