import { createStylexBunPlugin } from "@stylexjs/unplugin/bun";

export default createStylexBunPlugin({
  dev: false,
  runtimeInjection: true,
  useCSSLayers: false,
  unstable_moduleResolution: { type: "commonJS", rootDir: import.meta.dir },
});
