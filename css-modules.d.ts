// Ambient shim so `import './x.css'` side-effect imports typecheck in any checkout.
// Expo provides this via `expo/types` when its generated `.expo/types` are present;
// this makes tsc robust in fresh worktrees where that generation hasn't run.
declare module '*.css';
