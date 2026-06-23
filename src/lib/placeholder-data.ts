// Placeholder content for the MVP shell. Replace this module with real
// Supabase-backed queries once the Hillwise product/data model is defined.

export type Item = {
  id: string;
  title: string;
  subtitle: string;
  body: string;
};

export const PLACEHOLDER_ITEMS: Item[] = [
  {
    id: '1',
    title: 'Welcome to Hillwise',
    subtitle: 'Your cross-platform foundation',
    body: 'This screen is a placeholder. It exists to exercise the navigation, theming, and build pipeline across iOS, Android, and web. Swap it for real features once the product is defined.',
  },
  {
    id: '2',
    title: 'One codebase, three platforms',
    subtitle: 'Expo + React Native + Web',
    body: 'Every screen you see here renders natively on iOS and Android and as a web page, from a single TypeScript codebase.',
  },
  {
    id: '3',
    title: 'Auth is wired up',
    subtitle: 'Powered by Supabase',
    body: 'Sign-in, sign-up, and session persistence are already connected. Configure your Supabase keys in .env to go live.',
  },
];

export function getItem(id: string): Item | undefined {
  return PLACEHOLDER_ITEMS.find((item) => item.id === id);
}
