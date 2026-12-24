import { pluginGemkit } from '@mantou/gemkit/plugin';
import { defineConfig } from '@rsbuild/core';

export default defineConfig({
  html: {
    favicon: './public/icon.png',
  },
  plugins: [
    pluginGemkit({
      site: 'https://browser4agent.xianqiao.wang',
      title: 'Browser4Agent — Let any AI agent use your real browser',
      titleTemplate: '%s | Browser4Agent',
    }),
  ],
});
