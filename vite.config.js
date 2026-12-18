export default {
  base: './',
  server: {
    headers: {
      'Cache-Control': 'public, max-age=3600',
    },
  },
  preview: {
    headers: {
      'Cache-Control': 'public, max-age=3600',
    },
  },
};
