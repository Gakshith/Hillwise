// Pure: validate an Apple sign-in credential and extract its identity token.
// Dependency-free so it unit-tests without RN/expo mocks. Apple only returns a
// usable identityToken on success; a missing one means we must not proceed.
export function identityTokenFrom(credential: { identityToken?: string | null }): string {
  if (!credential.identityToken) {
    throw new Error('Apple sign-in did not return an identity token.');
  }
  return credential.identityToken;
}
