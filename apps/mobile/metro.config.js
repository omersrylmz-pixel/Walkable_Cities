// Metro yapılandırması (Expo + monorepo).
//
// Aynı repoda Next.js paneli (`apps/web/.next`) ve derleme çıktıları da var.
// Metro'nun varsayılan dosya izleyicisi bunları da tarayınca Windows'ta
// "lstat ... UNKNOWN" hatasıyla çökebiliyor. Panelin derleme klasörlerini ve
// diğer çalışma alanlarının önbelleklerini izleme dışında bırakıyoruz.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

config.resolver.blockList = [
  // Panelin Next.js çıktıları ve önbellekleri
  new RegExp(`${escape(path.join(monorepoRoot, 'apps', 'web', '.next'))}.*`),
  new RegExp(`${escape(path.join(monorepoRoot, 'apps', 'web', 'node_modules'))}.*`),
  // Kök ve çalışma alanı önbellekleri
  new RegExp(`${escape(path.join(monorepoRoot, 'node_modules', '.cache'))}.*`),
  new RegExp(`${escape(path.join(monorepoRoot, '.git'))}.*`),
  // Diğer worktree kopyaları (varsa) mobil kaynaklarını ikilemesin
  /[/\\]yaya-alani-ihlal-platformu-worktrees[/\\].*/,
];

module.exports = config;
