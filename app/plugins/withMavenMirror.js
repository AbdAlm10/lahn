// Google's Maven (dl.google.com) answers 404 from Syria, so the Android build can't
// fetch androidx/play-services libraries. Aliyun mirrors the same artifacts.
// Approved by the user on 2026-12-09.
const { withProjectBuildGradle, withSettingsGradle } = require("expo/config-plugins");

const MIRRORS = `
    maven { url 'https://maven.aliyun.com/repository/google' }
    maven { url 'https://maven.aliyun.com/repository/central' }`;

module.exports = function withMavenMirror(config) {
  config = withProjectBuildGradle(config, (c) => {
    if (!c.modResults.contents.includes("maven.aliyun.com")) {
      c.modResults.contents = c.modResults.contents.replace(/allprojects\s*\{\s*repositories\s*\{/, (m) => m + MIRRORS);
    }
    return c;
  });
  config = withSettingsGradle(config, (c) => {
    if (!c.modResults.contents.includes("maven.aliyun.com")) {
      c.modResults.contents = c.modResults.contents.replace(/pluginManagement\s*\{/, (m) => `${m}\n  repositories {${MIRRORS}\n    gradlePluginPortal()\n    google()\n    mavenCentral()\n  }`);
    }
    return c;
  });
  return config;
};
