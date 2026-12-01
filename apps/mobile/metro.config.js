const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");
const config = getDefaultConfig(__dirname);
// O app mantém instalação independente; compartilha apenas módulos sem dependências React.
config.watchFolders = [
  ...config.watchFolders,
  path.resolve(__dirname, "../../packages/client"),
];
module.exports = config;
