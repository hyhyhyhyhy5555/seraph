const { AndroidConfig, withAndroidColors, withAndroidColorsNight } = require("expo/config-plugins");
const palette = require("../src/theme/palette.json");

function applyPalette(config, scheme) {
  for (const [token, values] of Object.entries(palette)) {
    config.modResults = AndroidConfig.Colors.assignColorValue(config.modResults, {
      name: `seraph_${token.toLowerCase()}`,
      value: values[scheme]
    });
  }

  return config;
}

module.exports = function withAndroidThemeColors(config) {
  config = withAndroidColors(config, (mod) => applyPalette(mod, "light"));
  return withAndroidColorsNight(config, (mod) => applyPalette(mod, "dark"));
};
