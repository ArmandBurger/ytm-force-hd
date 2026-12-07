import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  manifestVersion: 3,
  manifest: {
    name: 'YTM Force HD',
    short_name: 'YTM Force HD',
    description:
      'Automatically plays YouTube Music videos at the highest quality up to your configured maximum, with a quick-override dropdown.',
    permissions: ['storage'],
    host_permissions: ['https://music.youtube.com/*'],
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      128: 'icon/128.png',
    },
    action: {
      default_title: 'YTM Force HD',
      default_icon: {
        16: 'icon/16.png',
        32: 'icon/32.png',
        48: 'icon/48.png',
        128: 'icon/128.png',
      },
    },
  },
});
