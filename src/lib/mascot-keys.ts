/**
 * Tech の技術タグ → 背面に組み上がるマスコットの名前（src/lib/stage/mascots.ts の MASCOT_SPRITES）。
 * ステージ本体を読まずに index.astro のフロントマターから参照するため、別ファイルにしてある。
 * キーは index.astro の techStack の表示名そのまま。ここに無いタグには何も出ない。
 */
export type MascotKey =
  | 'go' | 'php' | 'python' | 'typescript' | 'rust' | 'csharp'
  | 'laravel' | 'octane' | 'echo' | 'fastapi' | 'svelte' | 'react' | 'vue' | 'astro'
  /** フレームワークの形を小さく次々と出す */
  | 'any';

export const MASCOT_OF: Record<string, MascotKey> = {
  Go: 'go',
  PHP: 'php',
  Python: 'python',
  TypeScript: 'typescript',
  Rust: 'rust',
  'C# / .NET': 'csharp',
  Laravel: 'laravel',
  'Laravel Octane (FrankenPHP)': 'octane',
  Echo: 'echo',
  FastAPI: 'fastapi',
  Svelte: 'svelte',
  React: 'react',
  Vue: 'vue',
  Astro: 'astro',
  各種フレームワーク対応可能: 'any',
};
