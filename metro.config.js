const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// Exclude non-app folders and native build caches so Metro's file watcher
// on Windows does not time out ("Failed to start watch mode").
const extraBlockList = [
  /[\\/]Web[\\/].*/,
  /[\\/]jobs-services-module[\\/].*/,
  /[\\/]android[\\/](app[\\/]build|build|\.gradle)[\\/].*/,
  /[\\/]ios[\\/]build[\\/].*/,
  /[\\/]\.git[\\/].*/,
];

config.resolver.blockList = Array.isArray(config.resolver.blockList)
  ? [...config.resolver.blockList, ...extraBlockList]
  : config.resolver.blockList
    ? [config.resolver.blockList, ...extraBlockList]
    : extraBlockList;

module.exports = config;
