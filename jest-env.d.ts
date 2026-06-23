// Force inclusion of Jest's global types (describe/it/expect/jest).
// Expo's base tsconfig sets customConditions: ["react-native"], which prevents
// @types/jest from being auto-included; this explicit reference restores it.
/// <reference types="jest" />
